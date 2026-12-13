"""Labeling phases, item distribution and kappa calculation."""

import random
from collections import defaultdict
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..db import get_db
from ..kappa import interpret, next_phase_advice, raw_agreement, select_kappa
from ..models import (Annotation, Assignment, Guideline, Item, Phase,
                      PhaseAnnotator, Project, ProjectMember, User)
from ..security import current_user, require_admin
from ..stats import item_total, phase_payload

router = APIRouter(prefix="/api", tags=["phases"])


class PhaseIn(BaseModel):
    mode: str = "overlap"
    percent: float = 10
    annotator_ids: list[int]


def pick_fresh_items(db: Session, project_id: int, wanted: int):
    """Return unlabeled items, shuffled and spread across sources."""
    used = {row[0] for row in db.query(Annotation.item_id).filter(
        Annotation.project_id == project_id).distinct()}
    items = [item for item in db.query(Item).filter(Item.project_id == project_id).all()
             if item.id not in used]
    random.Random(project_id * 7919 + wanted).shuffle(items)
    buckets = defaultdict(list)
    for item in items:
        buckets[item.source or "نامشخص"].append(item)
    ordered, keys = [], sorted(buckets)
    while len(ordered) < len(items):
        for key in keys:
            if buckets[key]:
                ordered.append(buckets[key].pop(0))
    return ordered[:wanted]


def latest_guideline_version(db: Session, project_id: int) -> int:
    """Return the newest guideline version number."""
    row = db.query(Guideline).filter(Guideline.project_id == project_id).order_by(
        Guideline.version.desc()).first()
    return row.version if row else 1


def phase_with_advice(db: Session, phase: Phase) -> dict:
    """Return the phase detail with the next-phase advice."""
    payload = phase_payload(db, phase)
    project = phase.project
    current_guideline = latest_guideline_version(db, project.id)
    payload["advice"] = next_phase_advice(
        phase.kappa, project.kappa_threshold,
        max(item_total(db, project.id) - _labeled(db, project.id), 0),
        current_guideline > phase.guideline_version, len(phase.annotators))
    payload["guideline_changed"] = current_guideline > phase.guideline_version
    return payload


def _labeled(db: Session, project_id: int) -> int:
    return db.query(func.count(func.distinct(Annotation.item_id))).filter(
        Annotation.project_id == project_id).scalar() or 0


@router.get("/projects/{project_id}/phases")
def list_phases(project_id: int, user: User = Depends(current_user),
                db: Session = Depends(get_db)):
    """Return the phases of a project with progress."""
    phases = db.query(Phase).filter(Phase.project_id == project_id).order_by(Phase.idx).all()
    if user.role != "admin" and not db.get(ProjectMember, (project_id, user.id)):
        raise HTTPException(403, "عضو این پروژه نیستید.")
    return [phase_with_advice(db, phase) for phase in phases]


@router.post("/projects/{project_id}/phases")
def create_phase(project_id: int, body: PhaseIn, admin: User = Depends(require_admin),
                 db: Session = Depends(get_db)):
    """Create a phase and assign its items to annotators."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, "پروژه پیدا نشد.")
    if body.mode not in ("overlap", "single"):
        raise HTTPException(400, "نوع فاز نامعتبر است.")
    member_ids = [row.user_id for row in db.query(ProjectMember).filter(
        ProjectMember.project_id == project_id).all()]
    annotator_ids = [user_id for user_id in body.annotator_ids if user_id in member_ids]
    need = 2 if body.mode == "overlap" else 1
    if len(annotator_ids) < need:
        raise HTTPException(400, "برای این فاز دست‌کم %d برچسب‌زن لازم است." % need)
    total = item_total(db, project_id)
    if total == 0:
        raise HTTPException(400, "پروژه آیتمی ندارد؛ نخست دیتاست را بارگذاری کنید.")
    wanted = max(1, round(total * max(0.0, min(body.percent, 100.0)) / 100))
    items = pick_fresh_items(db, project_id, wanted)
    if not items:
        raise HTTPException(400, "آیتم بدون برچسب برای این فاز نمانده است.")
    idx = (db.query(func.max(Phase.idx)).filter(Phase.project_id == project_id).scalar() or 0) + 1
    phase = Phase(project_id=project_id, idx=idx, mode=body.mode, percent=body.percent,
                  guideline_version=latest_guideline_version(db, project_id))
    db.add(phase)
    db.flush()
    for user_id in annotator_ids:
        db.add(PhaseAnnotator(phase_id=phase.id, user_id=user_id))
    for position, item in enumerate(items):
        targets = annotator_ids if body.mode == "overlap" else [annotator_ids[position % len(annotator_ids)]]
        for user_id in targets:
            db.add(Assignment(phase_id=phase.id, item_id=item.id, user_id=user_id))
    db.commit()
    return phase_with_advice(db, phase)


@router.get("/phases/{phase_id}")
def get_phase(phase_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Return one phase."""
    phase = db.get(Phase, phase_id)
    if not phase:
        raise HTTPException(404, "فاز پیدا نشد.")
    if user.role != "admin" and not any(row.user_id == user.id for row in phase.annotators):
        raise HTTPException(403, "این فاز به شما اختصاص ندارد.")
    return phase_with_advice(db, phase)


@router.post("/phases/{phase_id}/close")
def close_phase(phase_id: int, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    """Close the phase, compute kappa and store the advice."""
    phase = db.get(Phase, phase_id)
    if not phase:
        raise HTTPException(404, "فاز پیدا نشد.")
    if phase.status == "closed":
        raise HTTPException(409, "این فاز پیش‌تر بسته شده است.")
    rows = db.query(Annotation).filter(Annotation.phase_id == phase.id).all()
    grouped = defaultdict(list)
    for row in rows:
        grouped[row.item_id].append(row.label_id)
    per_item = list(grouped.values())
    raters = len(phase.annotators)
    kappa = select_kappa(per_item, raters)
    phase.kappa = kappa
    phase.agreement = raw_agreement(per_item)
    phase.status = "closed"
    phase.closed_at = datetime.now(timezone.utc)
    project = phase.project
    current_guideline = latest_guideline_version(db, project.id)
    remaining = max(item_total(db, project.id) - _labeled(db, project.id), 0)
    advice = next_phase_advice(kappa, project.kappa_threshold, remaining,
                               current_guideline > phase.guideline_version, raters)
    phase.proposal = advice["message"]
    if remaining == 0:
        project.status = "completed"
    db.commit()
    payload = phase_with_advice(db, phase)
    payload["advice"] = advice
    payload["interpretation"] = interpret(kappa)
    return payload


@router.delete("/phases/{phase_id}")
def delete_phase(phase_id: int, admin: User = Depends(require_admin),
                 db: Session = Depends(get_db)):
    """Delete a phase that has no annotations."""
    phase = db.get(Phase, phase_id)
    if not phase:
        raise HTTPException(404, "فاز پیدا نشد.")
    used = db.query(func.count(Annotation.id)).filter(Annotation.phase_id == phase_id).scalar() or 0
    if used:
        raise HTTPException(409, "این فاز داوری دارد و حذف نمی‌شود.")
    db.query(Assignment).filter(Assignment.phase_id == phase_id).delete()
    db.delete(phase)
    db.commit()
    return {"ok": True}
