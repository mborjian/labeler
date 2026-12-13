"""The annotator queue, phase closing and export."""

from fastapi.testclient import TestClient


def bearer(client: TestClient, username: str, password: str = "pass1") -> dict[str, str]:
    token = client.post("/api/auth/login", json={"username": username, "password": password}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def label_all(client: TestClient, headers: dict[str, str], phase_id: int) -> int:
    done = 0
    while True:
        payload = client.get(f"/api/phases/{phase_id}/next", headers=headers).json()
        if payload["done"]:
            return done
        response = client.post(
            "/api/annotations",
            json={"assignment_id": payload["assignment_id"], "label_id": payload["labels"][0]["id"]},
            headers=headers,
        )
        assert response.status_code == 200
        done += 1


def make_project(client: TestClient, admin: dict[str, str]) -> tuple[dict, list[int]]:
    ids = []
    for name in ("sara", "ali"):
        ids.append(
            client.post(
                "/api/users",
                json={"username": name, "name": name, "password": "pass1"},
                headers=admin,
            ).json()["id"]
        )
    project = client.post(
        "/api/projects",
        json={
            "name": "News",
            "labels": [{"name": "A"}, {"name": "B"}],
            "guideline": "Rule",
            "annotator_ids": ids,
        },
        headers=admin,
    ).json()
    rows = "\n".join(f'{{"text": "Headline number {index}"}}' for index in range(4))
    client.post(
        f"/api/projects/{project['id']}/dataset",
        files={"file": ("data.jsonl", rows, "application/x-ndjson")},
        headers=admin,
    )
    return project, ids


def test_overlapping_phase_reaches_full_agreement(client: TestClient, admin: dict[str, str]):
    project, ids = make_project(client, admin)
    phase = client.post(
        f"/api/projects/{project['id']}/phases",
        json={"mode": "overlap", "percent": 100, "annotator_ids": ids},
        headers=admin,
    ).json()
    assert phase["assignments"] == 8

    for name in ("sara", "ali"):
        assert label_all(client, bearer(client, name), phase["id"]) == 4

    closed = client.post(f"/api/phases/{phase['id']}/close", headers=admin).json()
    assert closed["status"] == "closed"
    assert closed["kappa"] == 1.0
    assert closed["agreement"] == 1.0
    assert closed["advice"]["mode"] in ("single", "overlap")


def test_undo_puts_the_item_back_in_the_queue(client: TestClient, admin: dict[str, str]):
    project, ids = make_project(client, admin)
    phase = client.post(
        f"/api/projects/{project['id']}/phases",
        json={"mode": "single", "percent": 100, "annotator_ids": [ids[0]]},
        headers=admin,
    ).json()
    headers = bearer(client, "sara")
    first = client.get(f"/api/phases/{phase['id']}/next", headers=headers).json()
    client.post(
        "/api/annotations",
        json={"assignment_id": first["assignment_id"], "label_id": first["labels"][0]["id"]},
        headers=headers,
    )
    undo = client.delete(f"/api/annotations/{first['assignment_id']}", headers=headers)
    assert undo.status_code == 200
    assert undo.json()["progress"]["done"] == 0
    again = client.get(f"/api/phases/{phase['id']}/next", headers=headers).json()
    assert again["assignment_id"] == first["assignment_id"]


def test_closed_phase_ends_the_queue(client: TestClient, admin: dict[str, str]):
    project, ids = make_project(client, admin)
    phase = client.post(
        f"/api/projects/{project['id']}/phases",
        json={"mode": "single", "percent": 100, "annotator_ids": [ids[0]]},
        headers=admin,
    ).json()
    client.post(f"/api/phases/{phase['id']}/close", headers=admin)
    payload = client.get(
        f"/api/phases/{phase['id']}/next",
        headers={**bearer(client, "sara"), "Accept-Language": "en"},
    ).json()
    assert payload["done"] is True
    assert payload["reason"] == "This phase is closed."


def test_export_preview_and_csv(client: TestClient, admin: dict[str, str]):
    project, ids = make_project(client, admin)
    phase = client.post(
        f"/api/projects/{project['id']}/phases",
        json={"mode": "overlap", "percent": 100, "annotator_ids": ids},
        headers=admin,
    ).json()
    for name in ("sara", "ali"):
        label_all(client, bearer(client, name), phase["id"])

    preview = client.get(f"/api/projects/{project['id']}/export/preview", headers=admin).json()
    assert preview["rows"] == 4

    response = client.get(f"/api/projects/{project['id']}/export?format=csv", headers=admin)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert response.text.lstrip("\ufeff").startswith("id,text,label")

    without_labels = client.get(
        f"/api/projects/{project['id']}/export/preview",
        headers=admin,
        params={"only_complete": "false", "dedupe": "false"},
    ).json()
    assert without_labels["rows"] == 4


def test_annotator_only_sees_assigned_phases(client: TestClient, admin: dict[str, str]):
    project, ids = make_project(client, admin)
    phase = client.post(
        f"/api/projects/{project['id']}/phases",
        json={"mode": "single", "percent": 100, "annotator_ids": [ids[0]]},
        headers=admin,
    ).json()
    theirs = client.get(f"/api/phases/{phase['id']}", headers=bearer(client, "sara"))
    other = client.get(f"/api/phases/{phase['id']}", headers=bearer(client, "ali"))
    assert theirs.status_code == 200
    assert other.status_code == 403


def test_unknown_phase_is_reported(client: TestClient, admin: dict[str, str]):
    response = client.get("/api/phases/999", headers={**admin, "Accept-Language": "en"})
    assert response.status_code == 404
    assert response.json()["detail"] == "Phase not found."
