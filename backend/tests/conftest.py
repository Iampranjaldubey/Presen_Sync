import os

# Configure before the app imports its settings.
os.environ.setdefault("DATABASE_URL", "sqlite:///./test.db")
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-0123456789abcdefghijklmnop")
os.environ.setdefault("QR_SIGNING_SECRET", "test-qr-secret-0123456789abcdefghijklmnop")

import pytest
from fastapi.testclient import TestClient

from app.db import Base, SessionLocal, engine
from app.main import app
from app.models import Role, User
from app.ratelimit import limiter
from app.security import hash_password

PASSWORD = "correct-horse-battery"


@pytest.fixture(autouse=True)
def _fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    limiter.reset()
    yield


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def make_user():
    def _make(email: str, role: Role = Role.student, name: str = "Test User", roll_no: str | None = None) -> User:
        with SessionLocal() as db:
            u = User(email=email, full_name=name, role=role, roll_no=roll_no, password_hash=hash_password(PASSWORD))
            db.add(u)
            db.commit()
            return u

    return _make


@pytest.fixture
def login(client):
    def _login(email: str, password: str = PASSWORD) -> dict[str, str]:
        r = client.post("/auth/login", json={"email": email, "password": password})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    return _login


@pytest.fixture
def teacher(make_user, login):
    make_user("teacher@test.dev", Role.teacher, "Prof. Rao")
    return login("teacher@test.dev")


@pytest.fixture
def student(make_user, login):
    make_user("student@test.dev", Role.student, "Diya Patel", "21CS002")
    return login("student@test.dev")


@pytest.fixture
def admin(make_user, login):
    make_user("admin@test.dev", Role.admin, "Asha Admin")
    return login("admin@test.dev")


@pytest.fixture
def course(client, teacher, student):
    """A course owned by `teacher` with `student` enrolled."""
    r = client.post("/courses", json={"code": "cs301", "name": "Operating Systems"}, headers=teacher)
    assert r.status_code == 201, r.text
    c = r.json()
    r = client.post("/courses/join", json={"join_code": c["join_code"]}, headers=student)
    assert r.status_code == 200, r.text
    return c
