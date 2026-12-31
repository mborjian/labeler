"""Export of labeled data."""

import csv
import io
import json
import random
from collections import Counter, defaultdict
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..db import get_db
from ..i18n import t
from ..models import Annotation, Item, Label, Phase, Project, User
from ..security import require_viewer
from .projects import normalize_text

router = APIRouter(prefix="/api", tags=["export"])

FIELDS = ("id", "text", "label", "label_name", "source", "url", "published_at", "category", "votes")


def votes_text(votes: list[dict]) -> str:
    """Return the votes as one CSV cell."""
    return "; ".join(f"{vote['user']}={vote['label']}" for vote in votes)


def build_rows(db: Session, project_id: int):
    """Return export rows with the votes of every annotator per item."""
    labels = {label.id: label for label in db.query(Label).filter(
        Label.project_id == project_id).all()}
    usernames = {user.id: user.username for user in db.query(User).all()}
    review_ids = {row[0] for row in db.query(Phase.id).filter(
        Phase.project_id == project_id, Phase.mode == "review").all()}
    grouped = defaultdict(list)
    for row in db.query(Annotation).filter(Annotation.project_id == project_id).order_by(
            Annotation.id).all():
        grouped[row.item_id].append(row)
    rows = []
    for item in db.query(Item).filter(Item.project_id == project_id).order_by(Item.id).all():
        votes = grouped.get(item.id, [])
        counts = Counter(vote.label_id for vote in votes)
        label_id = counts.most_common(1)[0][0] if counts else None
        review_votes = [vote for vote in votes if vote.phase_id in review_ids]
        if review_votes:
            label_id = review_votes[-1].label_id
        rows.append({
            "id": item.id,
            "external_id": item.external_id,
            "text": normalize_text(item.text),
            "lead": normalize_text(item.lead),
            "label_id": label_id,
            "label": labels[label_id].name if label_id in labels else "",
            "annotations": len(votes),
            "agreement": True if review_votes else (len(counts) <= 1 if votes else None),
            "source": item.source,
            "url": item.url,
            "published_at": item.published_at,
            "category": item.category,
            "votes": [{"user": usernames.get(vote.user_id, str(vote.user_id)),
                       "label": labels[vote.label_id].name if vote.label_id in labels else ""}
                      for vote in votes],
        })
    return rows


def filtered(rows, only_complete, drop_disagreements, dedupe):
    """Apply the export filters and count what was dropped."""
    dropped = Counter()
    seen = set()
    result = []
    for row in rows:
        if only_complete and not row["label"]:
            dropped["unlabeled"] += 1
            continue
        if drop_disagreements and row["agreement"] is False:
            dropped["disagreement"] += 1
            continue
        key = row["text"].casefold()
        if dedupe and key in seen:
            dropped["duplicate"] += 1
            continue
        seen.add(key)
        result.append(row)
    return result, dict(dropped)


def balanced(rows, max_per_label):
    """Cap every class to the smallest class size."""
    groups = defaultdict(list)
    for row in rows:
        groups[row["label"]].append(row)
    if len(groups) < 2:
        return rows, {}
    target = max_per_label or min(len(group) for group in groups.values())
    result = []
    for label, group in groups.items():
        random.Random(f"{label}-{len(group)}").shuffle(group)
        result.extend(group[:target])
    random.Random(17).shuffle(result)
    return result, {"cap_per_label": target}


@router.get("/projects/{project_id}/export/preview")
def preview(project_id: int, only_complete: bool = True, drop_disagreements: bool = False,
            dedupe: bool = True, balance: bool = False, max_per_label: int = 0,
            admin: User = Depends(require_viewer), db: Session = Depends(get_db)):
    """Return the export row counts before download."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, t("project.notFound"))
    rows, dropped = filtered(build_rows(db, project_id), only_complete,
                             drop_disagreements, dedupe)
    info = {}
    if balance:
        rows, info = balanced(rows, max_per_label)
    return {"rows": len(rows), "dropped": dropped,
            "by_label": dict(Counter(row["label"] for row in rows)), **info}


@router.get("/projects/{project_id}/export")
def download(project_id: int, format: str = "jsonl", only_complete: bool = True,
             drop_disagreements: bool = False, dedupe: bool = True, balance: bool = False,
             max_per_label: int = 0, admin: User = Depends(require_viewer),
             db: Session = Depends(get_db)):
    """Return the export file as JSONL or CSV."""
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, t("project.notFound"))
    rows, _ = filtered(build_rows(db, project_id), only_complete,
                       drop_disagreements, dedupe)
    if balance:
        rows, _ = balanced(rows, max_per_label)
    filename = project.name.replace(" ", "-").replace("/", "-")
    ascii_name = f"dataset-{project.id}"
    if format == "csv":
        buffer = io.StringIO()
        writer = csv.DictWriter(buffer, fieldnames=FIELDS, extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow({**row, "votes": votes_text(row["votes"])})
        body = "\ufeff" + buffer.getvalue()
        media = "text/csv; charset=utf-8"
        suffix = "csv"
    else:
        body = "\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n"
        media = "application/x-ndjson; charset=utf-8"
        suffix = "jsonl"
    headers = {"Content-Disposition": (f'attachment; filename="{ascii_name}-export.{suffix}"; '
                                       f"filename*=UTF-8''{quote(filename)}-export.{suffix}")}
    return Response(content=body.encode("utf-8"), media_type=media, headers=headers)
