"""Annotator account management for admins."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..db import get_db
from ..i18n import t
from ..models import Annotation, Assignment, User
from ..security import hash_password, require_admin

router = APIRouter(prefix="/api/users", tags=["users"])


class UserIn(BaseModel):
    username: str
    name: str = ""
    password: str
    role: str = "annotator"


class UserPatch(BaseModel):
    name: str | None = None
    password: str | None = None
    is_active: bool | None = None


@router.get("")
def list_users(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Return every account with its work counts."""
    rows = db.query(User).order_by(User.id).all()
    result = []
    for user in rows:
        done = db.query(func.count(Assignment.id)).filter(
            Assignment.user_id == user.id, Assignment.status == "done").scalar() or 0
        labels = db.query(func.count(Annotation.id)).filter(
            Annotation.user_id == user.id).scalar() or 0
        result.append({"id": user.id, "username": user.username, "name": user.name,
                       "role": user.role, "is_active": user.is_active,
                       "assignments_done": done, "annotations": labels,
                       "created_at": user.created_at.isoformat()})
    return result


@router.post("")
def create_user(body: UserIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Create an annotator, observer or admin account."""
    username = body.username.strip().lower()
    if not username or len(body.password) < 4:
        raise HTTPException(400, t("users.invalidInput"))
    if body.role not in ("admin", "annotator", "observer"):
        raise HTTPException(400, t("users.invalidInput"))
    if db.query(User).filter(User.username == username).first():
        raise HTTPException(409, t("users.usernameTaken"))
    user = User(username=username, name=body.name.strip() or username,
                role=body.role,
                **hash_password(body.password))
    db.add(user)
    db.commit()
    return {"id": user.id, "username": user.username, "name": user.name, "role": user.role}


@router.patch("/{user_id}")
def patch_user(user_id: int, body: UserPatch, admin: User = Depends(require_admin),
               db: Session = Depends(get_db)):
    """Update the display name, the password or the active flag."""
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, t("users.notFound"))
    if body.name is not None:
        user.name = body.name.strip()
    if body.password:
        if len(body.password) < 4:
            raise HTTPException(400, t("users.shortPassword"))
        digest = hash_password(body.password)
        user.salt = digest["salt"]
        user.password_hash = digest["password_hash"]
    if body.is_active is not None and user.role != "admin":
        user.is_active = body.is_active
    db.commit()
    return {"ok": True}
