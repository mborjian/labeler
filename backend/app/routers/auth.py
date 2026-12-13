"""Login, logout and the current user."""

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..db import get_db
from ..i18n import t
from ..models import AuthSession, User
from ..security import current_user, hash_password, login, logout, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginIn(BaseModel):
    username: str
    password: str


class ProfileIn(BaseModel):
    name: str


class PasswordIn(BaseModel):
    current_password: str
    new_password: str


def user_payload(user: User) -> dict:
    """Return the public user shape for the frontend."""
    return {"id": user.id, "username": user.username, "name": user.name, "role": user.role}


@router.post("/login")
def sign_in(body: LoginIn, db: Session = Depends(get_db)):
    """Return a session token and the user, or raise 401."""
    result = login(db, body.username, body.password)
    if not result:
        raise HTTPException(401, t("auth.invalidCredentials"))
    token, user = result
    return {"token": token, "user": user_payload(user)}


@router.post("/logout")
def sign_out(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """End the current session."""
    header = request.headers.get("authorization", "")
    logout(db, user, header[7:].strip())
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(current_user)):
    """Return the user that owns the token."""
    return user_payload(user)


@router.patch("/me")
def update_me(body: ProfileIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Change the display name of the caller."""
    name = body.name.strip()
    if not name:
        raise HTTPException(400, t("profile.nameRequired"))
    user.name = name
    db.commit()
    return user_payload(user)


@router.post("/me/password")
def change_password(body: PasswordIn, request: Request, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    """Change the caller's password and end the other sessions of that user."""
    if not verify_password(body.current_password, user.salt, user.password_hash):
        raise HTTPException(400, t("profile.wrongPassword"))
    if len(body.new_password) < 4:
        raise HTTPException(400, t("users.shortPassword"))
    digest = hash_password(body.new_password)
    user.salt = digest["salt"]
    user.password_hash = digest["password_hash"]
    header = request.headers.get("authorization", "")
    token = header[7:].strip()
    db.query(AuthSession).filter(AuthSession.user_id == user.id,
                                 AuthSession.token != token).delete()
    db.commit()
    return {"ok": True}
