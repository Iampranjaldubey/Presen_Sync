import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest

from app import qr
from app.geo_face import haversine_m
from app.models import Role

# A classroom at IIT Bombay's main building, and a point about 1.1 km north.
CLASS = (19.1334, 72.9133)
FAR = (19.1434, 72.9133)
FACE = [0.05] * 128
SIMILAR_FACE = [0.06] * 128  # distance ~0.11
OTHER_FACE = [-0.05] * 128  # distance ~1.13


def start(client, teacher, course, **kw):
    body = {"title": "Lecture 4", "duration_minutes": 60, "require_face": False, **kw}
    r = client.post(f"/courses/{course['id']}/sessions", json=body, headers=teacher)
    assert r.status_code == 201, r.text
    return r.json()


def token_for(client, teacher, session):
    r = client.get(f"/sessions/{session['id']}/qr", headers=teacher)
    assert r.status_code == 200, r.text
    return r.json()["token"]


def check_in(client, headers, token, **kw):
    return client.post("/attendance/check-in", json={"token": token, **kw}, headers=headers)


# ---------- QR token unit tests ----------


def test_qr_token_roundtrip_and_rotation():
    sid = uuid.uuid4()
    now = 1_000_000.0
    token, expires_in = qr.issue(sid, now)
    assert 0 < expires_in <= 15
    assert qr.verify(token, now) == sid
    assert qr.verify(token, now + 15) == sid  # previous window still accepted
    with pytest.raises(qr.ExpiredToken):
        qr.verify(token, now + 31)


def test_qr_token_tampering_rejected():
    sid = uuid.uuid4()
    token, _ = qr.issue(sid)
    prefix, s, window, sig = token.split(".")
    future = f"{prefix}.{s}.{int(window) + 100}.{sig}"
    other = qr.issue(uuid.uuid4())[0].split(".")[1]
    for bad in (future, f"{prefix}.{other}.{window}.{sig}", "garbage", token[:-2] + "xx"):
        with pytest.raises(qr.InvalidToken):
            qr.verify(bad)


def test_haversine_known_distance():
    assert haversine_m(*CLASS, *FAR) == pytest.approx(1112, rel=0.01)


# ---------- check-in flow ----------


def test_successful_check_in_and_teacher_sees_it(client, teacher, student, course):
    s = start(client, teacher, course)
    r = check_in(client, student, token_for(client, teacher, s))
    assert r.status_code == 201, r.text
    assert r.json()["course_code"] == "CS301"

    rows = client.get(f"/sessions/{s['id']}/attendance", headers=teacher).json()
    assert rows[0]["present"] is True and rows[0]["method"] == "qr"
    assert client.get(f"/sessions/{s['id']}", headers=teacher).json()["present_count"] == 1


def test_duplicate_check_in_rejected(client, teacher, student, course):
    s = start(client, teacher, course)
    tok = token_for(client, teacher, s)
    assert check_in(client, student, tok).status_code == 201
    assert check_in(client, student, tok).status_code == 409


def test_concurrent_check_ins_record_once(client, teacher, student, course):
    s = start(client, teacher, course)
    tok = token_for(client, teacher, s)
    with ThreadPoolExecutor(max_workers=5) as pool:
        codes = list(pool.map(lambda _: check_in(client, student, tok).status_code, range(5)))
    assert codes.count(201) == 1
    assert client.get(f"/sessions/{s['id']}", headers=teacher).json()["present_count"] == 1


def test_forged_token_rejected(client, teacher, student, course):
    s = start(client, teacher, course)
    sid = uuid.UUID(s["id"])
    forged = f"ps1.{qr._b64(sid.bytes)}.{qr.current_window()}.AAAAAAAAAAAAAAAAAAAAAA"
    r = check_in(client, student, forged)
    assert r.status_code == 400
    assert "not a valid" in r.json()["detail"]


def test_expired_token_rejected(client, teacher, student, course, monkeypatch):
    s = start(client, teacher, course)
    tok = token_for(client, teacher, s)
    real = time.time
    monkeypatch.setattr(qr.time, "time", lambda: real() + 60)
    r = check_in(client, student, tok)
    assert r.status_code == 400
    assert "expired" in r.json()["detail"]


def test_unenrolled_student_rejected(client, teacher, course, make_user, login):
    s = start(client, teacher, course)
    make_user("s2@test.dev")
    r = check_in(client, login("s2@test.dev"), token_for(client, teacher, s))
    assert r.status_code == 403


def test_closed_session_rejected(client, teacher, student, course):
    s = start(client, teacher, course)
    tok = token_for(client, teacher, s)
    client.post(f"/sessions/{s['id']}/close", headers=teacher)
    assert check_in(client, student, tok).status_code == 409
    assert client.get(f"/sessions/{s['id']}/qr", headers=teacher).status_code == 409


def test_only_one_live_session_per_course(client, teacher, course):
    start(client, teacher, course)
    r = client.post(f"/courses/{course['id']}/sessions", json={}, headers=teacher)
    assert r.status_code == 409


def test_teacher_cannot_check_in(client, teacher, course):
    s = start(client, teacher, course)
    assert check_in(client, teacher, token_for(client, teacher, s)).status_code == 403


def test_other_teacher_cannot_get_qr(client, teacher, course, make_user, login):
    s = start(client, teacher, course)
    make_user("t2@test.dev", Role.teacher)
    assert client.get(f"/sessions/{s['id']}/qr", headers=login("t2@test.dev")).status_code == 404


# ---------- geofence ----------


def test_geofence(client, teacher, student, course):
    s = start(client, teacher, course, latitude=CLASS[0], longitude=CLASS[1], radius_m=100)
    tok = token_for(client, teacher, s)

    missing = check_in(client, student, tok)
    assert missing.status_code == 400 and "Location is required" in missing.json()["detail"]

    far = check_in(client, student, tok, latitude=FAR[0], longitude=FAR[1], accuracy_m=10)
    assert far.status_code == 403 and "from the classroom" in far.json()["detail"]

    vague = check_in(client, student, tok, latitude=CLASS[0], longitude=CLASS[1], accuracy_m=900)
    assert vague.status_code == 400 and "imprecise" in vague.json()["detail"]

    ok = check_in(client, student, tok, latitude=CLASS[0] + 0.0003, longitude=CLASS[1], accuracy_m=12)
    assert ok.status_code == 201
    assert 30 < ok.json()["distance_m"] < 40


def test_session_needs_both_coordinates(client, teacher, course):
    r = client.post(f"/courses/{course['id']}/sessions", json={"latitude": 19.1}, headers=teacher)
    assert r.status_code == 422


# ---------- face ----------


def test_face_enrollment_once(client, student):
    assert client.put("/me/face", json={"descriptor": FACE}, headers=student).json()["has_face"] is True
    assert client.put("/me/face", json={"descriptor": OTHER_FACE}, headers=student).status_code == 409


def test_face_descriptor_validated(client, student):
    assert client.put("/me/face", json={"descriptor": [0.1] * 12}, headers=student).status_code == 422
    assert client.put("/me/face", json={"descriptor": [5.0] * 128}, headers=student).status_code == 422


def test_face_required_session(client, teacher, student, course, admin):
    s = start(client, teacher, course, require_face=True)
    tok = token_for(client, teacher, s)

    assert check_in(client, student, tok, face_descriptor=FACE).status_code == 412  # not enrolled yet
    client.put("/me/face", json={"descriptor": FACE}, headers=student)

    assert check_in(client, student, tok).status_code == 400
    mismatch = check_in(client, student, tok, face_descriptor=OTHER_FACE)
    assert mismatch.status_code == 403 and "did not match" in mismatch.json()["detail"]

    assert check_in(client, student, tok, face_descriptor=SIMILAR_FACE).status_code == 201
    actions = [e["action"] for e in client.get("/admin/audit", headers=admin).json()]
    assert "attendance.face_mismatch" in actions


def test_admin_resets_face(client, student, admin):
    client.put("/me/face", json={"descriptor": FACE}, headers=student)
    me = client.get("/me", headers=student).json()
    assert client.delete(f"/admin/users/{me['id']}/face", headers=admin).status_code == 204
    assert client.put("/me/face", json={"descriptor": OTHER_FACE}, headers=student).status_code == 200


# ---------- manual marking, reports, history ----------


def test_manual_mark_and_unmark(client, teacher, student, course):
    s = start(client, teacher, course)
    sid = client.get("/me", headers=student).json()["id"]
    url = f"/sessions/{s['id']}/attendance/{sid}"
    assert client.put(url, headers=teacher).status_code == 204
    assert client.put(url, headers=teacher).status_code == 204  # idempotent
    rows = client.get(f"/sessions/{s['id']}/attendance", headers=teacher).json()
    assert rows[0]["method"] == "manual"
    assert client.delete(url, headers=teacher).status_code == 204
    assert client.get(f"/sessions/{s['id']}/attendance", headers=teacher).json()[0]["present"] is False


def test_rate_limit_on_check_in(client, teacher, student, course):
    start(client, teacher, course)
    codes = [check_in(client, student, "ps1.bad.token.value").status_code for _ in range(13)]
    assert codes[-1] == 429


def test_report_history_and_csv(client, teacher, student, course, make_user, login):
    s1 = start(client, teacher, course)
    check_in(client, student, token_for(client, teacher, s1))
    client.post(f"/sessions/{s1['id']}/close", headers=teacher)
    start(client, teacher, course)

    # The open second lecture isn't counted yet.
    report = client.get(f"/courses/{course['id']}/report", headers=teacher).json()
    assert report["total_sessions"] == 1
    assert report["rows"][0]["attended"] == 1 and report["rows"][0]["percent"] == 100.0
    assert report["rows"][0]["attended_session_ids"] == [s1["id"]]

    # The second lecture is still open and not attended, so it isn't an absence yet.
    mine = client.get("/me/attendance", headers=student).json()
    assert mine["courses"][0]["percent"] == 100.0
    assert [i["present"] for i in mine["recent"]] == [True]

    live = client.get("/sessions/live", headers=student).json()
    assert len(live) == 1

    csv = client.get(f"/courses/{course['id']}/report.csv", headers=teacher)
    assert csv.headers["content-type"].startswith("text/csv")
    assert "Diya Patel,21CS002" in csv.text


def test_csv_neutralises_formulas(client, teacher, course, make_user, login):
    make_user("evil@test.dev", name="=HYPERLINK(1)")
    client.post("/courses/join", json={"join_code": course["join_code"]}, headers=login("evil@test.dev"))
    text = client.get(f"/courses/{course['id']}/report.csv", headers=teacher).text
    assert "'=HYPERLINK(1)" in text
