"""Projects, dataset import, labels, guidelines and members."""

import csv
import html
import io
import json
import re

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..db import get_db
from ..i18n import t
from ..models import (Annotation, Guideline, Item, Label, Phase, Project,
                      ProjectMember, User)
from ..security import current_user, require_admin, require_viewer
from ..stats import project_payload

router = APIRouter(prefix="/api", tags=["projects"])

_CHARS = str.maketrans({"ي": "ی", "ك": "ک", "ى": "ی", "ۀ": "ه", "أ": "ا", "إ": "ا", "ؤ": "و"})
_PUNCT = re.compile(r"[^\w\u0600-\u06ff]+")
_SPACE = re.compile(r"\s+")

TEXT_FIELDS = ("title", "headline", "text", "message_text", "statement")
LEAD_FIELDS = ("lead", "excerpt", "summary", "description")
SOURCE_FIELDS = ("source_name", "source", "domain")
URL_FIELDS = ("url", "link", "message_url")
CATEGORY_FIELDS = ("category", "content_category")
DATE_FIELDS = ("date", "published_at", "message_date")
ID_FIELDS = ("external_id", "id", "message_id")


class LabelIn(BaseModel):
    name: str
    color: str = "#6366f1"
    shortcut: str = ""
    description: str = ""


class ProjectIn(BaseModel):
    name: str
    description: str = ""
    kappa_threshold: float = 0.6
    blind_mode: bool = True
    labels: list[LabelIn] = []
    guideline: str = ""
    annotator_ids: list[int] = []


class ProjectPatch(BaseModel):
    name: str | None = None
    description: str | None = None
    kappa_threshold: float | None = None
    blind_mode: bool | None = None
    status: str | None = None


class GuidelineIn(BaseModel):
    content: str


class MembersIn(BaseModel):
    user_ids: list[int]


def normalize_text(value):
    """Return single-line text without tags or Arabic letter variants."""
    text = re.sub(r"<[^>]+>", " ", value or "")
    text = html.unescape(text).translate(_CHARS)
    text = re.sub(r"[\u200c\u200d]", "", text)
    return _SPACE.sub(" ", text).strip()


def dedupe_key(text):
    """Return the comparison key used to drop duplicates."""
    base = normalize_text(text).casefold()
    return _SPACE.sub(" ", _PUNCT.sub(" ", base)).strip()


def first_value(row, names):
    """Return the first non-empty value among the given field names."""
    for name in names:
        value = row.get(name)
        if value not in (None, ""):
            return str(value)
    return ""


def parse_dataset(raw, filename):
    """Return raw rows from JSONL, JSON or CSV bytes."""
    text = raw.decode("utf-8-sig", errors="replace")
    name = (filename or "").lower()
    if name.endswith(".csv"):
        return list(csv.DictReader(io.StringIO(text)))
    if name.endswith(".jsonl") or name.endswith(".ndjson"):
        rows = []
        for line in text.splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                rows.append(json.loads(line))
            except ValueError:
                continue
        return rows
    try:
        data = json.loads(text)
    except ValueError:
        rows = []
        for line in text.splitlines():
            try:
                rows.append(json.loads(line))
            except ValueError:
                continue
        return rows
    if isinstance(data, dict):
        for key in ("items", "data", "records", "rows"):
            if isinstance(data.get(key), list):
                return data[key]
        return [data]
    return data if isinstance(data, list) else []


@router.get("/projects")
def list_projects(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Return the projects of an admin, or the projects a member joined."""
    query = db.query(Project)
    if user.role != "admin":
        query = query.join(ProjectMember, ProjectMember.project_id == Project.id).filter(
            ProjectMember.user_id == user.id)
    result = []
    for project in query.order_by(Project.id.desc()).all():
        items = db.query(func.count(Item.id)).filter(Item.project_id == project.id).scalar() or 0
        labeled = db.query(func.count(func.distinct(Annotation.item_id))).filter(
            Annotation.project_id == project.id).scalar() or 0
        latest_phase = db.query(Phase).filter(Phase.project_id == project.id).order_by(
            Phase.idx.desc(), Phase.id.desc()).first()
        result.append({"id": project.id, "name": project.name, "status": project.status,
                       "items": items, "annotated": labeled,
                       "remaining": max(items - labeled, 0),
                       "labels": len(project.labels),
                       "phases": db.query(func.count(Phase.id)).filter(
                           Phase.project_id == project.id).scalar() or 0,
                       "kappa": latest_phase.kappa if latest_phase else None,
                       "created_at": project.created_at.isoformat()})
    return result


@router.post("/projects")
def create_project(body: ProjectIn, admin: User = Depends(require_admin),
                   db: Session = Depends(get_db)):
    """Create a project with its labels and first guideline."""
    if not body.name.strip():
        raise HTTPException(400, t("project.nameRequired"))
    if not body.labels:
        raise HTTPException(400, t("project.labelRequired"))
    project = Project(name=body.name.strip(), description=body.description.strip(),
                      kappa_threshold=body.kappa_threshold, blind_mode=body.blind_mode)
    db.add(project)
    db.flush()
    for index, label in enumerate(body.labels):
        db.add(Label(project_id=project.id, name=label.name.strip(),
                     color=label.color, shortcut=label.shortcut or str(index + 1),
                     description=label.description, sort_order=index))
    db.add(Guideline(project_id=project.id, version=1,
                     content=body.guideline.strip() or t("guideline.defaultContent")))
    for user_id in body.annotator_ids:
        member = db.get(User, user_id)
        if member and member.role in ("annotator", "admin"):
            db.add(ProjectMember(project_id=project.id, user_id=user_id))
    db.commit()
    return project_payload(db, project)


@router.get("/projects/{project_id}")
def get_project(project_id: int, user: User = Depends(current_user),
                db: Session = Depends(get_db)):
    """Return the project detail with statistics."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, t("project.notFound"))
    if user.role != "admin" and not db.get(ProjectMember, (project_id, user.id)):
        raise HTTPException(403, t("project.notMember"))
    return project_payload(db, project)


@router.patch("/projects/{project_id}")
def patch_project(project_id: int, body: ProjectPatch,
                  admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Update the project settings."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, t("project.notFound"))
    if body.name is not None and body.name.strip():
        project.name = body.name.strip()
    if body.description is not None:
        project.description = body.description
    if body.kappa_threshold is not None:
        project.kappa_threshold = max(0.0, min(1.0, body.kappa_threshold))
    if body.blind_mode is not None:
        project.blind_mode = body.blind_mode
    if body.status in ("running", "completed", "paused"):
        project.status = body.status
    db.commit()
    return project_payload(db, project)


@router.post("/projects/{project_id}/dataset")
async def upload_dataset(project_id: int, file: UploadFile = File(...),
                         admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Import a raw dataset and drop duplicates inside the project."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, t("project.notFound"))
    rows = parse_dataset(await file.read(), file.filename or "")
    if not rows:
        raise HTTPException(400, t("dataset.empty"))
    seen = {key for (key,) in db.query(Item.norm_text).filter(Item.project_id == project_id).all()}
    added = skipped = 0
    for row in rows:
        text = normalize_text(first_value(row, TEXT_FIELDS))
        if len(text) < 5:
            skipped += 1
            continue
        key = dedupe_key(text)
        if not key or key in seen:
            skipped += 1
            continue
        seen.add(key)
        db.add(Item(project_id=project_id, external_id=first_value(row, ID_FIELDS),
                    text=text, lead=normalize_text(first_value(row, LEAD_FIELDS))[:1200],
                    source=first_value(row, SOURCE_FIELDS), category=first_value(row, CATEGORY_FIELDS),
                    url=first_value(row, URL_FIELDS), published_at=first_value(row, DATE_FIELDS),
                    norm_text=key))
        added += 1
    db.commit()
    return {"added": added, "skipped": skipped, "total": added + skipped,
            "project": project_payload(db, project, with_stats=True)}


@router.get("/projects/{project_id}/items")
def list_items(project_id: int, offset: int = 0, limit: int = 20, q: str = "",
               admin: User = Depends(require_viewer), db: Session = Depends(get_db)):
    """Return one page of items for an admin or observer."""
    if user.role == "observer" and not db.get(ProjectMember, (project_id, user.id)):
        raise HTTPException(403, t("project.notMember"))
    query = db.query(Item).filter(Item.project_id == project_id)
    if q.strip():
        query = query.filter(Item.text.ilike(f"%{q.strip()}%"))
    total = query.count()
    rows = query.order_by(Item.id).offset(max(offset, 0)).limit(min(limit, 100)).all()
    return {"total": total, "items": [
        {"id": row.id, "text": row.text, "lead": row.lead, "source": row.source,
         "url": row.url, "published_at": row.published_at, "category": row.category}
        for row in rows]}


@router.get("/projects/{project_id}/guideline")
def get_guideline(project_id: int, user: User = Depends(current_user),
                  db: Session = Depends(get_db)):
    """Return the current guideline and its history."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, t("project.notFound"))
    if user.role != "admin" and not db.get(ProjectMember, (project_id, user.id)):
        raise HTTPException(403, t("project.notMember"))
    rows = db.query(Guideline).filter(Guideline.project_id == project_id).order_by(
        Guideline.version.desc()).all()
    if not rows:
        raise HTTPException(404, t("guideline.notFound"))
    return {"current": {"version": rows[0].version, "content": rows[0].content,
                        "created_at": rows[0].created_at.isoformat()},
            "history": [{"version": row.version, "content": row.content,
                         "created_at": row.created_at.isoformat()} for row in rows]}


@router.put("/projects/{project_id}/guideline")
def put_guideline(project_id: int, body: GuidelineIn,
                  admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Store a new guideline version."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, t("project.notFound"))
    last = db.query(Guideline).filter(Guideline.project_id == project_id).order_by(
        Guideline.version.desc()).first()
    version = (last.version + 1) if last else 1
    db.add(Guideline(project_id=project_id, version=version, content=body.content.strip()))
    db.commit()
    return {"version": version}


@router.post("/projects/{project_id}/labels")
def add_label(project_id: int, body: LabelIn, admin: User = Depends(require_admin),
              db: Session = Depends(get_db)):
    """Add a label to the project."""
    if not body.name.strip():
        raise HTTPException(400, t("label.nameRequired"))
    count = db.query(func.count(Label.id)).filter(Label.project_id == project_id).scalar() or 0
    label = Label(project_id=project_id, name=body.name.strip(), color=body.color,
                  shortcut=body.shortcut or str(count + 1), description=body.description,
                  sort_order=count)
    db.add(label)
    db.commit()
    return {"id": label.id, "name": label.name, "color": label.color,
            "shortcut": label.shortcut, "description": label.description}


@router.patch("/labels/{label_id}")
def patch_label(label_id: int, body: LabelIn, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    """Update a label."""
    label = db.get(Label, label_id)
    if not label:
        raise HTTPException(404, t("label.notFound"))
    label.name = body.name.strip() or label.name
    label.color = body.color
    label.shortcut = body.shortcut or label.shortcut
    label.description = body.description
    db.commit()
    return {"ok": True}


@router.delete("/labels/{label_id}")
def delete_label(label_id: int, admin: User = Depends(require_admin),
                 db: Session = Depends(get_db)):
    """Delete a label that no annotation uses."""
    label = db.get(Label, label_id)
    if not label:
        raise HTTPException(404, t("label.notFound"))
    used = db.query(func.count(Annotation.id)).filter(Annotation.label_id == label_id).scalar() or 0
    if used:
        raise HTTPException(409, t("label.inUse"))
    db.delete(label)
    db.commit()
    return {"ok": True}


@router.put("/projects/{project_id}/annotators")
def set_annotators(project_id: int, body: MembersIn, admin: User = Depends(require_admin),
                   db: Session = Depends(get_db)):
    """Replace the member list of the project."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, t("project.notFound"))
    db.query(ProjectMember).filter(ProjectMember.project_id == project_id).delete()
    for user_id in body.user_ids:
        user = db.get(User, user_id)
        if user and user.role in ("annotator", "admin", "observer"):
            db.add(ProjectMember(project_id=project_id, user_id=user_id))
    db.commit()
    return project_payload(db, project)
