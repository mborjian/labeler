"""SQLite engine, session factory and first-run seeding."""

import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
DB_PATH = Path(os.environ.get("LABELER_DB", str(BACKEND_DIR / "labeler.db")))

engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    """Yield one session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create missing tables and seed the admin account."""
    from . import models

    Base.metadata.create_all(engine)
    seed_admin()


def seed_admin():
    """Create the admin account from the environment when none exists."""
    from .models import User
    from .security import hash_password

    db = SessionLocal()
    try:
        if db.query(User).filter(User.role == "admin").first():
            return
        username = os.environ.get("LABELER_ADMIN", "admin")
        password = os.environ.get("LABELER_ADMIN_PASSWORD", "admin")
        db.add(User(username=username, name="مدیر پروژه", role="admin", **hash_password(password)))
        db.commit()
        print(f"[labeler] admin account created for {username}")
    finally:
        db.close()
