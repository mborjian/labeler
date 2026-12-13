"""Login, logout and the current user."""

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..db import get_db
from ..i18n import t
from ..models import User
from ..security import current_user, login, logout

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginIn(BaseModel):
    username: str
    password: str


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
