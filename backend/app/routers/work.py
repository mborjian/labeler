"""The annotator queue: next item, submit and undo."""

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..db import get_db
from ..i18n import t
from ..models import (Annotation, Assignment, Item, Label, Phase,
                      PhaseAnnotator, Project, ProjectMember, ReviewItem, User)
from ..security import current_user
from ..stats import majority_vote, phase_label

router = APIRouter(prefix="/api", tags=["work"])


class AnnotationIn(BaseModel):
    assignment_id: int
    label_id: int
    note: str = ""
    duration_ms: int = 0


def progress_of(db: Session, phase_id: int, user_id: int) -> dict:
    """Return the user's progress in the phase."""
    total = db.query(func.count(Assignment.id)).filter(
        Assignment.phase_id == phase_id, Assignment.user_id == user_id).scalar() or 0
    done = db.query(func.count(Assignment.id)).filter(
        Assignment.phase_id == phase_id, Assignment.user_id == user_id,
        Assignment.status == "done").scalar() or 0
    return {"total": total, "done": done, "remaining": max(total - done, 0)}


@router.get("/work")
def my_work(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Return the user's phases with progress."""
    rows = db.query(Phase).join(PhaseAnnotator, PhaseAnnotator.phase_id == Phase.id).filter(
        PhaseAnnotator.user_id == user.id).order_by(Phase.id.desc()).all()
    result = []
    for phase in rows:
        progress = progress_of(db, phase.id, user.id)
        if progress["total"] == 0:
            continue
        project = db.get(Project, phase.project_id)
        result.append({"phase_id": phase.id, "phase_idx": phase.idx,
                       "phase_label": phase_label(db, phase), "mode": phase.mode,
                       "status": phase.status, "project_id": project.id, "project_name": project.name,
                       **progress})
    return result


@router.get("/phases/{phase_id}/next")
def next_assignment(phase_id: int, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    """Return the next queued item for the user, or the end state."""
    phase = db.get(Phase, phase_id)
    if not phase:
        raise HTTPException(404, t("phase.notFound"))
    if not any(row.user_id == user.id for row in phase.annotators):
        raise HTTPException(403, t("phase.notYours"))
    project = db.get(Project, phase.project_id)
    progress = progress_of(db, phase_id, user.id)
    base = {"phase_id": phase.id, "phase_idx": phase.idx,
            "phase_label": phase_label(db, phase), "phase_status": phase.status,
            "phase_mode": phase.mode,
            "project_id": project.id, "project_name": project.name, "progress": progress,
            "labels": [{"id": label.id, "name": label.name, "color": label.color,
                        "shortcut": label.shortcut, "description": label.description}
                       for label in sorted(project.labels, key=lambda row: row.sort_order)],
            "blind": project.blind_mode, "guideline_version": phase.guideline_version}
    if phase.status != "open":
        return {**base, "done": True, "reason": t("phase.closed")}
    assignment = db.query(Assignment).filter(
        Assignment.phase_id == phase_id, Assignment.user_id == user.id,
        Assignment.status == "pending").order_by(Assignment.id).first()
    if not assignment:
        return {**base, "done": True, "reason": t("assignment.finished")}
    item = db.get(Item, assignment.item_id)
    item_payload = {"id": item.id, "text": item.text, "lead": "" if project.blind_mode else item.lead,
                    "source": "" if project.blind_mode else item.source,
                    "date": "" if project.blind_mode or phase.mode == "review" else item.published_at,
                    "url": "" if project.blind_mode else item.url}
    payload = {**base, "done": False, "assignment_id": assignment.id, "item": item_payload}
    if phase.mode == "review":
        review = db.query(ReviewItem).filter(
            ReviewItem.phase_id == phase.id, ReviewItem.item_id == item.id).first()
        votes: dict[str, int | None] = {}
        if review:
            try:
                votes = json.loads(review.votes or "{}")
            except ValueError:
                votes = {}
        vote_rows = []
        for key in sorted(votes, key=lambda value: int(value)):
            user = db.get(User, int(key))
            label_id = votes[key]
            label = db.get(Label, label_id) if label_id else None
            vote_rows.append({"user_id": int(key), "name": (user.name or user.username) if user else key,
                              "label_id": label_id, "label": label.name if label else ""})
        suggested = db.get(Label, review.suggested_label_id) if review and review.suggested_label_id else None
        final_id = majority_vote(votes)
        final_label = db.get(Label, final_id) if final_id else None
        payload["review"] = {"votes": vote_rows,
                             "suggestion": suggested.name if suggested else None,
                             "final": final_label.name if final_label else None}
    return payload


@router.post("/annotations")
def submit_annotation(body: AnnotationIn, user: User = Depends(current_user),
                      db: Session = Depends(get_db)):
    """Record or replace the user's label for one item."""
    assignment = db.get(Assignment, body.assignment_id)
    if not assignment or assignment.user_id != user.id:
        raise HTTPException(404, t("assignment.notFound"))
    phase = db.get(Phase, assignment.phase_id)
    if phase.status != "open":
        raise HTTPException(409, t("phase.closed"))
    project = db.get(Project, phase.project_id)
    label = db.get(Label, body.label_id)
    if not label or label.project_id != project.id:
        raise HTTPException(400, t("label.invalid"))
    existing = db.query(Annotation).filter(
        Annotation.phase_id == phase.id, Annotation.item_id == assignment.item_id,
        Annotation.user_id == user.id).first()
    duration = 0 if phase.mode == "review" else max(0, body.duration_ms)
    if existing:
        existing.label_id = label.id
        existing.note = body.note[:500]
        existing.duration_ms = duration
    else:
        db.add(Annotation(project_id=project.id, phase_id=phase.id, item_id=assignment.item_id,
                          user_id=user.id, label_id=label.id, note=body.note[:500],
                          guideline_version=phase.guideline_version, duration_ms=duration))
    assignment.status = "done"
    assignment.done_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True, "progress": progress_of(db, phase.id, user.id)}


@router.delete("/annotations/{assignment_id}")
def undo_annotation(assignment_id: int, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    """Drop the user's label and put the item back in the queue."""
    assignment = db.get(Assignment, assignment_id)
    if not assignment or assignment.user_id != user.id:
        raise HTTPException(404, t("assignment.notFound"))
    phase = db.get(Phase, assignment.phase_id)
    if phase.status != "open":
        raise HTTPException(409, t("phase.closed"))
    db.query(Annotation).filter(
        Annotation.phase_id == phase.id, Annotation.item_id == assignment.item_id,
        Annotation.user_id == user.id).delete()
    assignment.status = "pending"
    assignment.done_at = None
    db.commit()
    return {"ok": True, "progress": progress_of(db, phase.id, user.id)}


@router.get("/my/projects")
def my_projects(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Return the projects the user belongs to."""
    rows = db.query(Project).join(ProjectMember, ProjectMember.project_id == Project.id).filter(
        ProjectMember.user_id == user.id).all()
    return [{"id": project.id, "name": project.name} for project in rows]
