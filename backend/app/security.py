"""Password hashing, sessions and authentication dependencies."""

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .db import get_db
from .models import AuthSession, User

ITERATIONS = 120_000
SESSION_DAYS = 30


def hash_password(password, salt=None):
    """Return a salt and a PBKDF2 digest for the password."""
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), ITERATIONS).hex()
    return {"salt": salt, "password_hash": digest}


def verify_password(password, salt, expected):
    """Return True when the password matches the stored digest."""
    return hmac.compare_digest(hash_password(password, salt)["password_hash"], expected)


def login(db: Session, username: str, password: str):
    """Return a new session token and the user, or None."""
    user = db.query(User).filter(User.username == username.strip().lower()).first()
    if not user or not user.is_active or not verify_password(password, user.salt, user.password_hash):
        return None
    token = secrets.token_urlsafe(32)
    db.add(AuthSession(token=token, user_id=user.id,
                       expires_at=datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)))
    db.commit()
    return token, user


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Return the user that owns the bearer token, or raise 401."""
    header = request.headers.get("authorization", "")
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""
    if not token:
        raise HTTPException(401, "توکن دسترسی ارسال نشد.")
    row = db.query(AuthSession).filter(AuthSession.token == token).first()
    if not row:
        raise HTTPException(401, "نشست نامعتبر است.")
    expires = row.expires_at.replace(tzinfo=timezone.utc)
    if expires < datetime.now(timezone.utc):
        db.delete(row)
        db.commit()
        raise HTTPException(401, "نشست منقضی شده است.")
    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise HTTPException(401, "کاربر غیرفعال است.")
    return user


def require_admin(user: User = Depends(current_user)) -> User:
    """Return the admin user, or raise 403."""
    if user.role != "admin":
        raise HTTPException(403, "این بخش فقط برای مدیر است.")
    return user


def require_viewer(user: User = Depends(current_user)) -> User:
    """Return an admin or observer user, or raise 403."""
    if user.role not in ("admin", "observer"):
        raise HTTPException(403, "این بخش فقط برای مدیر و ناظر است.")
    return user


def logout(db: Session, user: User, token: str):
    """Delete the caller's session."""
    db.query(AuthSession).filter(AuthSession.token == token, AuthSession.user_id == user.id).delete()
    db.commit()
