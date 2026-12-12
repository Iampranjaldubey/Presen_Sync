from app.models import Role


def test_signup_creates_student_and_ignores_role(client):
    r = client.post(
        "/auth/signup",
        json={"email": "New@Test.dev", "full_name": "New Person", "password": "longenough", "role": "admin"},
    )
    assert r.status_code == 201
    body = r.json()
    assert body["role"] == "student"
    assert body["email"] == "new@test.dev"
    assert "password_hash" not in body


def test_signup_duplicate_email(client):
    payload = {"email": "a@test.dev", "full_name": "A Person", "password": "longenough"}
    assert client.post("/auth/signup", json=payload).status_code == 201
    assert client.post("/auth/signup", json=payload).status_code == 409


def test_signup_rejects_short_password(client):
    r = client.post("/auth/signup", json={"email": "a@test.dev", "full_name": "A", "password": "short"})
    assert r.status_code == 422


def test_login_wrong_password_and_unknown_email_look_the_same(client, make_user):
    make_user("s@test.dev")
    wrong = client.post("/auth/login", json={"email": "s@test.dev", "password": "nope-nope"})
    unknown = client.post("/auth/login", json={"email": "x@test.dev", "password": "nope-nope"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_me_requires_valid_token(client, student):
    assert client.get("/me").status_code == 401
    assert client.get("/me", headers={"Authorization": "Bearer garbage"}).status_code == 401
    r = client.get("/me", headers=student)
    assert r.status_code == 200
    assert r.json()["has_face"] is False


def test_refresh_rotates_and_detects_reuse(client, make_user):
    make_user("s@test.dev")
    tokens = client.post("/auth/login", json={"email": "s@test.dev", "password": "correct-horse-battery"}).json()

    first = client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert first.status_code == 200
    new_refresh = first.json()["refresh_token"]
    assert new_refresh != tokens["refresh_token"]

    # Reusing the old token fails and revokes the newer one as well.
    assert client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401
    assert client.post("/auth/refresh", json={"refresh_token": new_refresh}).status_code == 401


def test_logout_revokes_refresh_token(client, make_user):
    make_user("s@test.dev")
    tokens = client.post("/auth/login", json={"email": "s@test.dev", "password": "correct-horse-battery"}).json()
    assert client.post("/auth/logout", json={"refresh_token": tokens["refresh_token"]}).status_code == 204
    assert client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401


def test_login_is_rate_limited(client, make_user):
    make_user("s@test.dev")
    codes = [
        client.post("/auth/login", json={"email": "s@test.dev", "password": "wrong-pass"}).status_code
        for _ in range(11)
    ]
    assert codes[:10] == [401] * 10
    assert codes[10] == 429


def test_password_change_signs_out_other_sessions(client, make_user, login):
    make_user("s@test.dev")
    tokens = client.post("/auth/login", json={"email": "s@test.dev", "password": "correct-horse-battery"}).json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    bad = client.post(
        "/me/password", json={"current_password": "wrong", "new_password": "another-one"}, headers=headers
    )
    assert bad.status_code == 400
    ok = client.post(
        "/me/password",
        json={"current_password": "correct-horse-battery", "new_password": "another-one"},
        headers=headers,
    )
    assert ok.status_code == 204
    assert client.post("/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401
    login("s@test.dev", "another-one")


def test_deactivated_user_cannot_use_api(client, admin, make_user, login):
    u = make_user("s@test.dev", Role.student)
    headers = login("s@test.dev")
    r = client.patch(f"/admin/users/{u.id}", json={"is_active": False}, headers=admin)
    assert r.status_code == 200
    assert client.get("/me", headers=headers).status_code == 401
