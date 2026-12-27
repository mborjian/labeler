"""Project creation, dataset import, guidelines and members."""

from fastapi.testclient import TestClient


def make_project(client: TestClient, headers: dict[str, str], **overrides: object) -> dict:
    body = {
        "name": "News",
        "labels": [{"name": "A"}, {"name": "B"}],
        "guideline": "First rule.",
        **overrides,
    }
    response = client.post("/api/projects", json=body, headers=headers)
    assert response.status_code == 200
    return response.json()


def test_project_needs_a_name(client: TestClient, admin: dict[str, str]):
    response = client.post("/api/projects", json={"name": " ", "labels": [{"name": "A"}]}, headers=admin)
    assert response.status_code == 400


def test_project_needs_a_label(client: TestClient, admin: dict[str, str]):
    response = client.post("/api/projects", json={"name": "News", "labels": []}, headers=admin)
    assert response.status_code == 400


def test_project_keeps_labels_in_order(client: TestClient, admin: dict[str, str]):
    project = make_project(client, admin)
    assert [label["name"] for label in project["labels"]] == ["A", "B"]
    assert [label["shortcut"] for label in project["labels"]] == ["1", "2"]
    assert project["guideline"]["version"] == 1


def test_project_without_guideline_gets_a_placeholder(client: TestClient, admin: dict[str, str]):
    project = make_project(client, admin, guideline="")
    assert project["guideline"]["content"]


def test_dataset_import_drops_duplicates_and_short_rows(client: TestClient, admin: dict[str, str]):
    project = make_project(client, admin)
    lines = "\n".join(
        [
            '{"text": "First headline"}',
            '{"text": "First  headline"}',
            '{"text": "Second headline"}',
            '{"text": "abc"}',
        ]
    )
    response = client.post(
        f"/api/projects/{project['id']}/dataset",
        files={"file": ("data.jsonl", lines, "application/x-ndjson")},
        headers=admin,
    )
    assert response.status_code == 200
    assert response.json()["added"] == 2
    assert response.json()["skipped"] == 2


def test_dataset_import_rejects_an_empty_file(client: TestClient, admin: dict[str, str]):
    project = make_project(client, admin)
    response = client.post(
        f"/api/projects/{project['id']}/dataset",
        files={"file": ("data.jsonl", "", "application/x-ndjson")},
        headers=admin,
    )
    assert response.status_code == 400


def test_guideline_saves_a_new_version(client: TestClient, admin: dict[str, str]):
    project = make_project(client, admin)
    response = client.put(
        f"/api/projects/{project['id']}/guideline",
        json={"content": "Second rule."},
        headers=admin,
    )
    assert response.json()["version"] == 2
    history = client.get(f"/api/projects/{project['id']}/guideline", headers=admin).json()
    assert len(history["history"]) == 2
    assert history["current"]["content"] == "Second rule."


def test_members_are_replaced(client: TestClient, admin: dict[str, str]):
    project = make_project(client, admin)
    first = client.post(
        "/api/users",
        json={"username": "sara", "name": "Sara", "password": "pass1"},
        headers=admin,
    ).json()
    second = client.post(
        "/api/users",
        json={"username": "ali", "name": "Ali", "password": "pass1"},
        headers=admin,
    ).json()
    client.put(
        f"/api/projects/{project['id']}/annotators",
        json={"user_ids": [first["id"], second["id"]]},
        headers=admin,
    )
    client.put(f"/api/projects/{project['id']}/annotators", json={"user_ids": [first["id"]]}, headers=admin)
    detail = client.get(f"/api/projects/{project['id']}", headers=admin).json()
    assert [member["id"] for member in detail["annotators"]] == [first["id"]]


def test_annotator_cannot_read_a_foreign_project(client: TestClient, admin: dict[str, str]):
    project = make_project(client, admin)
    client.post(
        "/api/users",
        json={"username": "sara", "name": "Sara", "password": "pass1"},
        headers=admin,
    )
    token = client.post("/api/auth/login", json={"username": "sara", "password": "pass1"}).json()["token"]
    response = client.get(f"/api/projects/{project['id']}", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 403


def test_delete_a_label_in_use_is_refused(client: TestClient, admin: dict[str, str]):
    project = make_project(client, admin)
    label_id = project["labels"][0]["id"]
    client.post(
        "/api/users",
        json={"username": "sara", "name": "Sara", "password": "pass1"},
        headers=admin,
    ).json()
    sara = client.post("/api/auth/login", json={"username": "sara", "password": "pass1"}).json()
    sara_id = sara["user"]["id"]
    client.put(
        f"/api/projects/{project['id']}/annotators",
        json={"user_ids": [sara_id]},
        headers=admin,
    )
    client.post(
        f"/api/projects/{project['id']}/dataset",
        files={"file": ("data.jsonl", '{"text": "A long headline"}', "application/x-ndjson")},
        headers=admin,
    )
    phase = client.post(
        f"/api/projects/{project['id']}/phases",
        json={"mode": "single", "percent": 100, "annotator_ids": [sara_id]},
        headers=admin,
    ).json()
    sara_headers = {"Authorization": f"Bearer {sara['token']}"}
    assignment = client.get(f"/api/phases/{phase['id']}/next", headers=sara_headers).json()
    client.post(
        "/api/annotations",
        json={"assignment_id": assignment["assignment_id"], "label_id": label_id},
        headers=sara_headers,
    )
    assert client.delete(f"/api/labels/{label_id}", headers=admin).status_code == 409


def test_observer_sees_assigned_projects_and_every_guideline_version(
    client: TestClient, admin: dict[str, str]
):
    assigned = make_project(client, admin, name="Assigned")
    other = make_project(client, admin, name="Other")
    observer = client.post(
        "/api/users",
        json={"username": "nazar", "name": "Nazar", "password": "pass1", "role": "observer"},
        headers=admin,
    ).json()
    client.put(
        f"/api/projects/{assigned['id']}/annotators",
        json={"user_ids": [observer["id"]]},
        headers=admin,
    )
    client.put(
        f"/api/projects/{assigned['id']}/guideline",
        json={"content": "Second rule."},
        headers=admin,
    )
    token = client.post("/api/auth/login", json={"username": "nazar", "password": "pass1"}).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    projects = client.get("/api/projects", headers=headers)
    assert projects.status_code == 200
    assert [row["id"] for row in projects.json()] == [assigned["id"]]
    assert client.get(f"/api/projects/{other['id']}", headers=headers).status_code == 403

    guideline = client.get(f"/api/projects/{assigned['id']}/guideline", headers=headers)
    assert guideline.status_code == 200
    assert [row["version"] for row in guideline.json()["history"]] == [2, 1]
    assert client.get(f"/api/projects/{other['id']}/guideline", headers=headers).status_code == 403
