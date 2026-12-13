"""Login, session and message language."""

from fastapi.testclient import TestClient


def test_login_returns_token_and_user(client: TestClient):
    response = client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    assert response.status_code == 200
    assert response.json()["token"]
    assert response.json()["user"]["role"] == "admin"


def test_login_rejects_a_wrong_password(client: TestClient):
    response = client.post("/api/auth/login", json={"username": "admin", "password": "nope"})
    assert response.status_code == 401


def test_me_requires_a_token(client: TestClient):
    assert client.get("/api/auth/me").status_code == 401


def test_me_returns_the_token_owner(client: TestClient, admin: dict[str, str]):
    response = client.get("/api/auth/me", headers=admin)
    assert response.status_code == 200
    assert response.json()["username"] == "admin"


def test_logout_drops_the_session(client: TestClient, admin: dict[str, str]):
    assert client.post("/api/auth/logout", headers=admin).status_code == 200
    assert client.get("/api/auth/me", headers=admin).status_code == 401


def test_errors_follow_the_request_language(client: TestClient):
    english = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "nope"},
        headers={"Accept-Language": "en-US"},
    )
    persian = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "nope"},
        headers={"Accept-Language": "fa-IR"},
    )
    assert english.json()["detail"] == "The username or password is incorrect."
    assert persian.json()["detail"] == "نام کاربری یا گذرواژه درست نیست."


def test_health(client: TestClient):
    assert client.get("/api/health").json() == {"ok": True}
