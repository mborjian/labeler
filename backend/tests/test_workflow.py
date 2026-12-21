"""The annotator queue, phase closing and export."""

import json

from fastapi.testclient import TestClient


def bearer(client: TestClient, username: str, password: str = "pass1") -> dict[str, str]:
    token = client.post("/api/auth/login", json={"username": username, "password": password}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def label_all(client: TestClient, headers: dict[str, str], phase_id: int) -> int:
    return label_with(client, headers, phase_id, lambda _: 0)


def label_with(client: TestClient, headers: dict[str, str], phase_id: int, pick: object) -> int:
    done = 0
    while True:
        payload = client.get(f"/api/phases/{phase_id}/next", headers=headers).json()
        if payload["done"]:
            return done
        index = pick(done)
        response = client.post(
            "/api/annotations",
            json={"assignment_id": payload["assignment_id"], "label_id": payload["labels"][index]["id"]},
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


def test_half_phase_rechecks_disagreements_and_export_shows_the_third_vote(
    client: TestClient, admin: dict[str, str]
):
    project, ids = make_project(client, admin)
    phase = client.post(
        f"/api/projects/{project['id']}/phases",
        json={"mode": "overlap", "percent": 100, "annotator_ids": ids},
        headers=admin,
    ).json()
    label_all(client, bearer(client, "sara"), phase["id"])
    label_with(client, bearer(client, "ali"), phase["id"], lambda index: 0 if index < 2 else 1)
    closed = client.post(f"/api/phases/{phase['id']}/close", headers=admin).json()
    assert closed["kappa"] is not None

    third = client.post(
        "/api/users",
        json={"username": "reza", "name": "reza", "password": "pass1"},
        headers=admin,
    ).json()
    client.put(
        f"/api/projects/{project['id']}/annotators",
        json={"user_ids": [*ids, third["id"]]},
        headers=admin,
    )
    response = client.post(
        f"/api/projects/{project['id']}/phases",
        json={
            "parent_phase_id": phase["id"],
            "condition": "disagreement",
            "annotator_ids": [third["id"]],
        },
        headers=admin,
    )
    assert response.status_code == 200
    half = response.json()
    assert half["label"] == "1.5"
    assert half["parent_phase_id"] == phase["id"]
    assert half["items"] == 2
    assert half["mode"] == "single"
    assert [person["user_id"] for person in half["annotators"]] == [third["id"]]

    assert label_all(client, bearer(client, "reza"), half["id"]) == 2
    closed_half = client.post(f"/api/phases/{half['id']}/close", headers=admin).json()
    assert closed_half["status"] == "closed"

    export = client.get(f"/api/projects/{project['id']}/export?format=jsonl", headers=admin).text
    rows = [json.loads(line) for line in export.splitlines() if line.strip()]
    rechecked = [row for row in rows if any(vote["user"] == "reza" for vote in row["votes"])]
    assert len(rechecked) == 2
    assert all(len(row["votes"]) == 3 for row in rechecked)
    assert all(vote["label"] == "A" for row in rechecked for vote in row["votes"] if vote["user"] == "reza")

    csv_response = client.get(f"/api/projects/{project['id']}/export?format=csv", headers=admin)
    assert csv_response.status_code == 200
    assert csv_response.text.lstrip("\ufeff").splitlines()[0].endswith(",votes")
    assert "reza=A" in csv_response.text


def test_half_phase_needs_a_closed_parent_with_matching_items(client: TestClient, admin: dict[str, str]):
    project, ids = make_project(client, admin)
    phase = client.post(
        f"/api/projects/{project['id']}/phases",
        json={"mode": "overlap", "percent": 100, "annotator_ids": ids},
        headers=admin,
    ).json()
    body = {"parent_phase_id": phase["id"], "condition": "disagreement", "annotator_ids": [ids[0]]}
    open_parent = client.post(
        f"/api/projects/{project['id']}/phases", json=body, headers=admin
    )
    assert open_parent.status_code == 400

    label_all(client, bearer(client, "sara"), phase["id"])
    label_all(client, bearer(client, "ali"), phase["id"])
    client.post(f"/api/phases/{phase['id']}/close", headers=admin)
    no_disagreement = client.post(
        f"/api/projects/{project['id']}/phases", json=body, headers=admin
    )
    assert no_disagreement.status_code == 400
    bad_condition = client.post(
        f"/api/projects/{project['id']}/phases",
        json={**body, "condition": "other"},
        headers=admin,
    )
    assert bad_condition.status_code == 400
