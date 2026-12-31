"""Labeling phases, item distribution and kappa calculation."""

import json
import random
from collections import defaultdict
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..db import get_db
from ..i18n import t
from ..kappa import interpret, next_phase_advice, raw_agreement, select_kappa
from ..models import (Annotation, Assignment, Guideline, Item, Phase,
                      PhaseAnnotator, Project, ProjectMember, ReviewItem, User)
from ..security import current_user, require_admin
from ..stats import item_total, phase_payload

router = APIRouter(prefix="/api", tags=["phases"])


class PhaseIn(BaseModel):
    mode: str = "overlap"
    percent: float = 10
    annotator_ids: list[int]
    parent_phase_id: int | None = None
    condition: str = ""


class PhaseAnnotatorIn(BaseModel):
    user_id: int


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


def half_phase_items(db: Session, parent: Phase, condition: str) -> list[int]:
    """Return the item ids of a parent phase that match the half-phase condition."""
    parent_items = [row[0] for row in db.query(Assignment.item_id).filter(
        Assignment.phase_id == parent.id).distinct().all()]
    if condition == "all":
        return sorted(parent_items)
    votes = defaultdict(set)
    for item_id, label_id in db.query(Annotation.item_id, Annotation.label_id).filter(
            Annotation.phase_id == parent.id).all():
        votes[item_id].add(label_id)
    return sorted(item_id for item_id in parent_items if len(votes.get(item_id, set())) > 1)


def latest_votes(db: Session, project_id: int, item_id: int, exclude_phase_ids: list[int]) -> dict[str, int]:
    """Return the latest non-review label id of each annotator for one item."""
    query = db.query(Annotation.user_id, Annotation.label_id).filter(
        Annotation.project_id == project_id, Annotation.item_id == item_id)
    if exclude_phase_ids:
        query = query.filter(Annotation.phase_id.notin_(exclude_phase_ids))
    votes: dict[str, int] = {}
    for user_id, label_id in query.order_by(Annotation.created_at, Annotation.id).all():
        votes[str(user_id)] = label_id
    return votes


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
    phases = db.query(Phase).filter(Phase.project_id == project_id).order_by(Phase.idx, Phase.id).all()
    if user.role != "admin" and not db.get(ProjectMember, (project_id, user.id)):
        raise HTTPException(403, t("project.notMember"))
    return [phase_with_advice(db, phase) for phase in phases]


@router.post("/projects/{project_id}/phases")
def create_phase(project_id: int, body: PhaseIn, admin: User = Depends(require_admin),
                 db: Session = Depends(get_db)):
    """Create a phase and assign its items to annotators."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, t("project.notFound"))
    member_ids = [row.user_id for row in db.query(ProjectMember).filter(
        ProjectMember.project_id == project_id).all()]
    annotator_ids = [user_id for user_id in body.annotator_ids if user_id in member_ids
                     and (db.get(User, user_id) and db.get(User, user_id).role in ("annotator", "admin"))]
    if body.parent_phase_id is not None:
        parent = db.get(Phase, body.parent_phase_id)
        if not parent or parent.project_id != project_id:
            raise HTTPException(404, t("phase.notFound"))
        if parent.status != "closed":
            raise HTTPException(400, t("phase.parentNotClosed"))
        if body.condition not in ("all", "disagreement"):
            raise HTTPException(400, t("phase.invalidCondition"))
        if not annotator_ids:
            raise HTTPException(400, t("phase.annotatorsRequired", count=1))
        items = half_phase_items(db, parent, body.condition)
        if not items:
            raise HTTPException(400, t("phase.noMatchingItems"))
        phase = Phase(project_id=project_id, idx=parent.idx,
                      mode="overlap" if len(annotator_ids) > 1 else "single", percent=100,
                      parent_phase_id=parent.id, condition=body.condition,
                      guideline_version=latest_guideline_version(db, project_id))
        db.add(phase)
        db.flush()
        for user_id in annotator_ids:
            db.add(PhaseAnnotator(phase_id=phase.id, user_id=user_id))
        for item_id in items:
            for user_id in annotator_ids:
                db.add(Assignment(phase_id=phase.id, item_id=item_id, user_id=user_id))
        db.commit()
        return phase_with_advice(db, phase)
    if body.mode == "review":
        if not annotator_ids:
            raise HTTPException(400, t("phase.annotatorsRequired", count=1))
        review_ids = [row[0] for row in db.query(Phase.id).filter(
            Phase.project_id == project_id, Phase.mode == "review").all()]
        labeled_query = db.query(Annotation.item_id).filter(Annotation.project_id == project_id)
        if review_ids:
            labeled_query = labeled_query.filter(Annotation.phase_id.notin_(review_ids))
        item_ids = [row[0] for row in labeled_query.distinct().all()]
        if not item_ids:
            raise HTTPException(400, t("phase.noLabeledItems"))
        random.shuffle(item_ids)
        wanted = max(1, round(len(item_ids) * max(0.0, min(body.percent, 100.0)) / 100))
        chosen = item_ids[:wanted]
        idx = (db.query(func.max(Phase.idx)).filter(Phase.project_id == project_id).scalar() or 0) + 1
        phase = Phase(project_id=project_id, idx=idx, mode="review", percent=body.percent,
                      guideline_version=latest_guideline_version(db, project_id))
        db.add(phase)
        db.flush()
        for user_id in annotator_ids:
            db.add(PhaseAnnotator(phase_id=phase.id, user_id=user_id))
        for item_id in chosen:
            votes = latest_votes(db, project_id, item_id, review_ids)
            db.add(ReviewItem(phase_id=phase.id, item_id=item_id,
                              suggested_label_id=None, votes=json.dumps(votes)))
            for user_id in annotator_ids:
                db.add(Assignment(phase_id=phase.id, item_id=item_id, user_id=user_id))
        db.commit()
        return phase_with_advice(db, phase)
    if body.mode not in ("overlap", "single"):
        raise HTTPException(400, t("phase.invalidMode"))
    need = 2 if body.mode == "overlap" else 1
    if len(annotator_ids) < need:
        raise HTTPException(400, t("phase.annotatorsRequired", count=need))
    total = item_total(db, project_id)
    if total == 0:
        raise HTTPException(400, t("phase.noItems"))
    wanted = max(1, round(total * max(0.0, min(body.percent, 100.0)) / 100))
    items = pick_fresh_items(db, project_id, wanted)
    if not items:
        raise HTTPException(400, t("phase.noFreshItems"))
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
        raise HTTPException(404, t("phase.notFound"))
    if user.role == "observer":
        if not db.get(ProjectMember, (phase.project_id, user.id)):
            raise HTTPException(403, t("project.notMember"))
    elif user.role != "admin" and not any(row.user_id == user.id for row in phase.annotators):
        raise HTTPException(403, t("phase.notYours"))
    return phase_with_advice(db, phase)


@router.post("/phases/{phase_id}/close")
def close_phase(phase_id: int, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    """Close the phase, compute kappa and store the advice."""
    phase = db.get(Phase, phase_id)
    if not phase:
        raise HTTPException(404, t("phase.notFound"))
    if phase.status == "closed":
        raise HTTPException(409, t("phase.alreadyClosed"))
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
    """Delete a phase with its labels and renumber the later phases."""
    phase = db.get(Phase, phase_id)
    if not phase:
        raise HTTPException(404, t("phase.notFound"))
    project_id = phase.project_id
    for child in db.query(Phase).filter(Phase.parent_phase_id == phase_id).all():
        db.query(Annotation).filter(Annotation.phase_id == child.id).delete()
        db.query(Assignment).filter(Assignment.phase_id == child.id).delete()
        db.query(ReviewItem).filter(ReviewItem.phase_id == child.id).delete()
        db.query(PhaseAnnotator).filter(PhaseAnnotator.phase_id == child.id).delete()
        db.delete(child)
    db.query(Annotation).filter(Annotation.phase_id == phase_id).delete()
    db.query(Assignment).filter(Assignment.phase_id == phase_id).delete()
    db.query(ReviewItem).filter(ReviewItem.phase_id == phase_id).delete()
    db.query(PhaseAnnotator).filter(PhaseAnnotator.phase_id == phase_id).delete()
    db.delete(phase)
    db.flush()
    normals = db.query(Phase).filter(Phase.project_id == project_id,
                                     Phase.parent_phase_id.is_(None),
                                     Phase.mode != "review").order_by(Phase.idx, Phase.id).all()
    for index, row in enumerate(normals, start=1):
        row.idx = index
    reviews = db.query(Phase).filter(Phase.project_id == project_id,
                                     Phase.mode == "review").order_by(Phase.id).all()
    for index, row in enumerate(reviews, start=len(normals) + 1):
        row.idx = index
    db.flush()
    parents = {row.id: row.idx for row in normals}
    for row in db.query(Phase).filter(Phase.project_id == project_id,
                                      Phase.parent_phase_id.isnot(None)).all():
        row.idx = parents.get(row.parent_phase_id, row.idx)
    db.commit()
    return {"ok": True}


@router.post("/phases/{phase_id}/annotators")
def add_phase_annotator(phase_id: int, body: PhaseAnnotatorIn,
                        admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Add a project member to a phase and assign the phase items to them."""
    phase = db.get(Phase, phase_id)
    if not phase:
        raise HTTPException(404, t("phase.notFound"))
    if not db.get(ProjectMember, (phase.project_id, body.user_id)):
        raise HTTPException(400, t("project.notMember"))
    member = db.get(User, body.user_id)
    if not member or member.role not in ("annotator", "admin"):
        raise HTTPException(400, t("project.notMember"))
    if db.get(PhaseAnnotator, (phase_id, body.user_id)):
        raise HTTPException(409, t("phase.annotatorExists"))
    db.add(PhaseAnnotator(phase_id=phase_id, user_id=body.user_id))
    item_ids = [row[0] for row in db.query(Assignment.item_id).filter(
        Assignment.phase_id == phase_id).distinct().all()]
    for item_id in item_ids:
        db.add(Assignment(phase_id=phase_id, item_id=item_id, user_id=body.user_id))
    db.commit()
    return phase_with_advice(db, phase)


@router.delete("/phases/{phase_id}/annotators/{user_id}")
def remove_phase_annotator(phase_id: int, user_id: int,
                           strategy: Literal["delete", "transfer"] = "delete",
                           transfer_to: int | None = None,
                           admin: User = Depends(require_admin),
                           db: Session = Depends(get_db)):
    """Remove a phase annotator, deleting or transferring their labels."""
    phase = db.get(Phase, phase_id)
    if not phase:
        raise HTTPException(404, t("phase.notFound"))
    if not db.get(PhaseAnnotator, (phase_id, user_id)):
        raise HTTPException(404, t("phase.annotatorNotFound"))
    if strategy == "transfer":
        if not transfer_to or transfer_to == user_id or not db.get(PhaseAnnotator, (phase_id, transfer_to)):
            raise HTTPException(400, t("phase.transferTargetInvalid"))
        for row in db.query(Annotation).filter(
                Annotation.phase_id == phase_id, Annotation.user_id == user_id).all():
            existing = db.query(Annotation).filter(
                Annotation.phase_id == phase_id, Annotation.item_id == row.item_id,
                Annotation.user_id == transfer_to).first()
            if existing:
                db.delete(row)
            else:
                row.user_id = transfer_to
        for row in db.query(Assignment).filter(
                Assignment.phase_id == phase_id, Assignment.user_id == user_id).all():
            existing = db.query(Assignment).filter(
                Assignment.phase_id == phase_id, Assignment.item_id == row.item_id,
                Assignment.user_id == transfer_to).first()
            if existing:
                if row.status == "done":
                    existing.status = row.status
                    existing.done_at = row.done_at
                db.delete(row)
            else:
                row.user_id = transfer_to
    else:
        db.query(Annotation).filter(
            Annotation.phase_id == phase_id, Annotation.user_id == user_id).delete()
        db.query(Assignment).filter(
            Assignment.phase_id == phase_id, Assignment.user_id == user_id).delete()
    db.query(PhaseAnnotator).filter(
        PhaseAnnotator.phase_id == phase_id, PhaseAnnotator.user_id == user_id).delete()
    db.commit()
    return phase_with_advice(db, phase)
