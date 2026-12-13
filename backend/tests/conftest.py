"""Fixtures with an isolated SQLite database."""

import os
import tempfile
from pathlib import Path

_DB_DIR = tempfile.mkdtemp(prefix="labeler-tests-")
os.environ["LABELER_DB"] = str(Path(_DB_DIR) / "test.db")
os.environ["LABELER_ADMIN"] = "admin"
os.environ["LABELER_ADMIN_PASSWORD"] = "admin"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, engine, init_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture()
def client() -> TestClient:
    """Return a client on a fresh database."""
    Base.metadata.drop_all(engine)
    init_db()
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def admin(client: TestClient) -> dict[str, str]:
    """Return the auth headers of the seeded admin."""
    response = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    return {"Authorization": f"Bearer {response.json()['token']}"}
