"""Shared statistics payloads for projects and phases."""

from sqlalchemy import func
from sqlalchemy.orm import Session

from .i18n import t
from .kappa import interpret
from .models import Annotation, Assignment, Guideline, Item, Phase, Project, User


def majority_vote(votes: dict[str, int | None]) -> int | None:
    """Return the single vote, or the strict majority label id, or None on a tie."""
    values = [value for value in votes.values() if value is not None]
    if not values:
        return None
    if len(values) == 1:
        return values[0]
    counts: dict[int, int] = {}
    for value in values:
        counts[value] = counts.get(value, 0) + 1
    best = max(counts, key=counts.get)
    leaders = [value for value, count in counts.items() if count == counts[best]]
    return best if len(leaders) == 1 and counts[best] >= 2 else None


def item_total(db: Session, project_id: int) -> int:
    """Return the number of items in the project."""
    return db.query(func.count(Item.id)).filter(Item.project_id == project_id).scalar() or 0


def annotated_total(db: Session, project_id: int) -> int:
    """Return the number of items that have at least one label."""
    return db.query(func.count(func.distinct(Annotation.item_id))).filter(
        Annotation.project_id == project_id).scalar() or 0


def phase_label(db: Session, phase: Phase) -> str:
    """Return the phase number, review number, or parent.5/parent.6 for half phases."""
    if phase.mode == "review":
        rows = db.query(Phase.id).filter(
            Phase.project_id == phase.project_id, Phase.mode == "review").order_by(Phase.id).all()
        position = next((index for index, row in enumerate(rows, start=1) if row[0] == phase.id), 1)
        return t("phase.reviewLabel", n=position)
    if not phase.parent_phase_id:
        return str(phase.idx)
    parent = db.get(Phase, phase.parent_phase_id)
    base = parent.idx if parent else phase.idx
    siblings = db.query(Phase.id).filter(
        Phase.parent_phase_id == phase.parent_phase_id).order_by(Phase.id).all()
    position = next((index for index, row in enumerate(siblings, start=1) if row[0] == phase.id), 1)
    return f"{base}.{4 + position}"


def phase_payload(db: Session, phase: Phase) -> dict:
    """Return one phase with its progress and member counts."""
    total = db.query(func.count(Assignment.id)).filter(Assignment.phase_id == phase.id).scalar() or 0
    done = db.query(func.count(Assignment.id)).filter(
        Assignment.phase_id == phase.id, Assignment.status == "done").scalar() or 0
    items = db.query(func.count(func.distinct(Assignment.item_id))).filter(
        Assignment.phase_id == phase.id).scalar() or 0
    members = []
    for row in phase.annotators:
        user = db.get(User, row.user_id)
        if not user:
            continue
        user_total = db.query(func.count(Assignment.id)).filter(
            Assignment.phase_id == phase.id, Assignment.user_id == user.id).scalar() or 0
        user_done = db.query(func.count(Assignment.id)).filter(
            Assignment.phase_id == phase.id, Assignment.user_id == user.id,
            Assignment.status == "done").scalar() or 0
        members.append({"user_id": user.id, "name": user.name or user.username,
                        "total": user_total, "done": user_done})
    return {
        "id": phase.id,
        "idx": phase.idx,
        "label": phase_label(db, phase),
        "parent_phase_id": phase.parent_phase_id,
        "condition": phase.condition,
        "mode": phase.mode,
        "percent": phase.percent,
        "status": phase.status,
        "kappa": phase.kappa,
        "kappa_label": interpret(phase.kappa) if phase.kappa is not None else "",
        "agreement": phase.agreement,
        "proposal": phase.proposal,
        "guideline_version": phase.guideline_version,
        "created_at": phase.created_at.isoformat(),
        "closed_at": phase.closed_at.isoformat() if phase.closed_at else None,
        "items": items,
        "assignments": total,
        "completed": done,
        "annotators": members,
    }


def project_payload(db: Session, project: Project, with_stats: bool = True) -> dict:
    """Return a project with its labels, guideline, members and optional stats."""
    payload = {
        "id": project.id,
        "name": project.name,
        "description": project.description,
        "kappa_threshold": project.kappa_threshold,
        "blind_mode": project.blind_mode,
        "status": project.status,
        "created_at": project.created_at.isoformat(),
        "labels": [{"id": label.id, "name": label.name, "color": label.color,
                    "shortcut": label.shortcut, "description": label.description}
                   for label in sorted(project.labels, key=lambda row: row.sort_order)],
    }
    latest = db.query(Guideline).filter(Guideline.project_id == project.id).order_by(
        Guideline.version.desc()).first()
    payload["guideline"] = {"version": latest.version, "content": latest.content,
                            "created_at": latest.created_at.isoformat()} if latest else None
    members = []
    observers = []
    for row in project.members:
        user = db.get(User, row.user_id)
        if not user:
            continue
        entry = {"id": user.id, "username": user.username, "name": user.name}
        if user.role == "observer":
            observers.append(entry)
        else:
            members.append(entry)
    payload["annotators"] = members
    payload["observers"] = observers
    if not with_stats:
        return payload

    total = item_total(db, project.id)
    labeled = annotated_total(db, project.id)
    counts = dict(db.query(Annotation.label_id, func.count(Annotation.id)).filter(
        Annotation.project_id == project.id).group_by(Annotation.label_id).all())
    payload["stats"] = {
        "items": total,
        "annotated": labeled,
        "remaining": max(total - labeled, 0),
        "annotations": db.query(func.count(Annotation.id)).filter(
            Annotation.project_id == project.id).scalar() or 0,
        "by_label": [{"id": label.id, "name": label.name, "color": label.color,
                      "count": counts.get(label.id, 0)}
                     for label in sorted(project.labels, key=lambda row: row.sort_order)],
        "by_annotator": [
            {"id": member["id"], "name": member["name"],
             "count": db.query(func.count(Annotation.id)).filter(
                 Annotation.project_id == project.id, Annotation.user_id == member["id"]).scalar() or 0}
            for member in members],
        "phases": [phase_payload(db, phase) for phase in sorted(project.phases, key=lambda row: (row.idx, row.id))],
    }
    return payload
