from app.models import Role


def test_teacher_creates_course_with_join_code(client, teacher):
    r = client.post("/courses", json={"code": "cs301", "name": "Operating Systems"}, headers=teacher)
    assert r.status_code == 201
    c = r.json()
    assert c["code"] == "CS301"
    assert len(c["join_code"]) == 8


def test_student_cannot_create_course(client, student):
    r = client.post("/courses", json={"code": "cs301", "name": "OS"}, headers=student)
    assert r.status_code == 403


def test_duplicate_course_code_for_same_teacher(client, teacher):
    payload = {"code": "CS301", "name": "OS"}
    assert client.post("/courses", json=payload, headers=teacher).status_code == 201
    assert client.post("/courses", json=payload, headers=teacher).status_code == 409


def test_student_join_hides_join_code(client, course, student):
    listed = client.get("/courses", headers=student).json()
    assert [c["id"] for c in listed] == [course["id"]]
    assert listed[0]["join_code"] is None
    assert listed[0]["student_count"] == 1


def test_join_is_idempotent_and_bad_code_404(client, course, student):
    again = client.post("/courses/join", json={"join_code": course["join_code"].lower()}, headers=student)
    assert again.status_code == 200
    assert again.json()["student_count"] == 1
    assert client.post("/courses/join", json={"join_code": "NOPE1234"}, headers=student).status_code == 404


def test_other_teacher_cannot_see_course(client, course, make_user, login):
    make_user("t2@test.dev", Role.teacher)
    other = login("t2@test.dev")
    assert client.get(f"/courses/{course['id']}", headers=other).status_code == 404
    assert client.get(f"/courses/{course['id']}/students", headers=other).status_code == 404
    assert client.get("/courses", headers=other).json() == []


def test_unenrolled_student_cannot_see_course(client, course, make_user, login):
    make_user("s2@test.dev")
    assert client.get(f"/courses/{course['id']}", headers=login("s2@test.dev")).status_code == 404


def test_roster_and_remove_student(client, course, teacher, student):
    roster = client.get(f"/courses/{course['id']}/students", headers=teacher).json()
    assert [e["student"]["full_name"] for e in roster] == ["Diya Patel"]
    sid = roster[0]["student"]["id"]
    assert client.delete(f"/courses/{course['id']}/students/{sid}", headers=teacher).status_code == 204
    assert client.get("/courses", headers=student).json() == []


def test_rotate_join_code_invalidates_old(client, course, teacher, make_user, login):
    old = course["join_code"]
    new = client.post(f"/courses/{course['id']}/join-code", headers=teacher).json()["join_code"]
    assert new != old
    make_user("s2@test.dev")
    s2 = login("s2@test.dev")
    assert client.post("/courses/join", json={"join_code": old}, headers=s2).status_code == 404
    assert client.post("/courses/join", json={"join_code": new}, headers=s2).status_code == 200


def test_announcements_scoped_by_course(client, course, teacher, student, admin, make_user, login):
    r = client.post(
        "/announcements", json={"title": "Quiz", "body": "Friday", "course_id": course["id"]}, headers=teacher
    )
    assert r.status_code == 201
    assert client.post("/announcements", json={"title": "All", "body": "x"}, headers=teacher).status_code == 403
    assert client.post("/announcements", json={"title": "Holiday", "body": "Monday"}, headers=admin).status_code == 201

    titles = {a["title"] for a in client.get("/announcements", headers=student).json()}
    assert titles == {"Quiz", "Holiday"}

    make_user("s2@test.dev")
    outsider = {a["title"] for a in client.get("/announcements", headers=login("s2@test.dev")).json()}
    assert outsider == {"Holiday"}


def test_admin_user_management(client, admin, make_user):
    u = make_user("s@test.dev", Role.student, "Kabir Singh")
    page = client.get("/admin/users", params={"q": "kabir"}, headers=admin).json()
    assert page["total"] == 1

    r = client.patch(f"/admin/users/{u.id}", json={"role": "teacher"}, headers=admin)
    assert r.json()["role"] == "teacher"

    created = client.post(
        "/admin/users",
        json={"email": "t@test.dev", "full_name": "New Teacher", "password": "longenough", "role": "teacher"},
        headers=admin,
    )
    assert created.status_code == 201

    actions = [e["action"] for e in client.get("/admin/audit", headers=admin).json()]
    assert "user.role_changed" in actions and "user.created" in actions

    stats = client.get("/admin/stats", headers=admin).json()
    assert stats["teachers"] == 2


def test_admin_cannot_demote_self(client, admin):
    me = client.get("/me", headers=admin).json()
    assert client.patch(f"/admin/users/{me['id']}", json={"role": "student"}, headers=admin).status_code == 400


def test_non_admin_blocked_from_admin_routes(client, teacher):
    assert client.get("/admin/users", headers=teacher).status_code == 403
