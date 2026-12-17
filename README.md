<p align="center">
  <img src="docs/screenshots/landing.png" alt="PresenSync landing page" width="860">
</p>

# PresenSync

[![CI](https://github.com/Iampranjaldubey/Presen_Sync/actions/workflows/ci.yml/badge.svg)](https://github.com/Iampranjaldubey/Presen_Sync/actions/workflows/ci.yml)

Lecture attendance that has to be taken in the room. A teacher projects a QR code that the server re-signs every 15 seconds. Students check in from their phone, and the server checks three things before marking them present: the code is current, the phone is inside the classroom's geofence, and the face matches the one the student registered.

The phone only collects the evidence. The server decides, so nothing the browser says about itself is trusted.

**Live:** https://presen-sync-srf6.vercel.app. The API runs on Render's free tier, so the first request after 15 idle minutes can take up to a minute.

## What it does

**Students** register their face once, join courses with an 8-character code, and check in in about ten seconds. Their home screen shows attendance per course against the 75% line.

**Teachers** start attendance at the top of a lecture, optionally pinning the room's location. They project the rotating code, watch the class list fill in, and can mark anyone by hand. The course page shows a register grid of students by lectures, and the register exports as CSV.

**Admins** create teacher accounts, change roles, disable accounts, reset a student's registered face, and review every change in the audit log.

<table>
  <tr>
    <td width="60%"><img src="docs/screenshots/live-session.png" alt="Teacher's live session with rotating QR code and class list"></td>
    <td><img src="docs/screenshots/check-in-phone.png" alt="Student check-in on a phone"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/register.png" alt="Course register grid"></td>
    <td><img src="docs/screenshots/student-phone.png" alt="Student home on a phone"></td>
  </tr>
</table>

## How a check-in is verified

```
Student phone                                       API (FastAPI)
─────────────                                       ─────────────
1. GPS fix  ───────────────┐
2. Camera: blink, then     │   POST /attendance/check-in
   128-number descriptor ──┼──▶ { token, lat, lon, accuracy, descriptor }
3. Scan projected QR ──────┘         │
                                     ├─ HMAC signature valid, issued in the current or previous 15 s window
                                     ├─ session is live, student is enrolled
                                     ├─ distance to the pinned room ≤ radius, GPS accuracy ≤ 150 m
                                     ├─ descriptor within 0.5 of the enrolled one (Euclidean)
                                     └─ INSERT, with UNIQUE(session_id, student_id) preventing a second mark
```

The QR code is scanned last, so the token reaches the server within seconds of being read. Each rule has a test in [`backend/tests/test_attendance.py`](backend/tests/test_attendance.py), including forged and expired tokens, out-of-range locations, face mismatches, and five check-ins sent at the same time.

[docs/security.md](docs/security.md) covers the threat model and what the system does not protect against.

## Stack

| | |
|---|---|
| API | Python, FastAPI, SQLAlchemy 2, Alembic, Pydantic, PyJWT, Argon2 |
| Database | PostgreSQL 16 |
| Web | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router |
| On-device ML | face-api (TensorFlow.js) for face descriptors and blink detection, qr-scanner |
| Tooling | pytest, Vitest and Testing Library, ruff, oxlint, Docker, GitHub Actions |

[docs/architecture.md](docs/architecture.md) covers the data model, the auth design and the main decisions.

## Run it locally

You need Docker. This starts Postgres, the API and the web app, with demo data loaded:

```sh
cp .env.example .env
# put a random value in JWT_SECRET and QR_SIGNING_SECRET, e.g.
#   python3 -c "import secrets; print(secrets.token_urlsafe(48))"
docker compose up --build
```

Open http://localhost:8080 and sign in with a demo account. The password for all of them is `demo-password`:

| Role | Email |
|---|---|
| Teacher | `teacher@presensync.dev` |
| Student | `student1@presensync.dev` through `student6@presensync.dev` |
| Admin | `admin@presensync.dev` |

The demo has two courses with four weeks of past lectures. To try a check-in, start attendance as the teacher in one window and sign in as a student on your phone or in a private window. Camera and location only work on `localhost` or over HTTPS.

### Without Docker

```sh
# API (Python 3.12+), with Postgres running on localhost:5432
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env               # fill in the two secrets
alembic upgrade head
python -m app.cli seed-demo        # optional
uvicorn app.main:app --reload      # http://localhost:8000/docs

# Web (Node 22+), in another terminal
cd frontend
npm install
npm run dev                        # http://localhost:5173, proxies /api to :8000
```

To create a real admin account instead of the demo one, run `python -m app.cli create-admin --email you@college.edu --name "Your Name"`.

### Tests

```sh
cd backend && pytest                                   # 46 tests; SQLite by default, set DATABASE_URL for Postgres
cd frontend && npm test && npm run lint && npm run typecheck
```

CI runs all of these on every pull request, the backend suite against Postgres. It also builds both Docker images and runs a smoke test against the composed stack.

## Deploy

[docs/deployment.md](docs/deployment.md) walks through a free setup: Neon for Postgres, Render for the API and Vercel for the web app.

## Project layout

```
backend/
  app/
    routers/      auth, me, courses, sessions, attendance, announcements, admin
    models.py     SQLAlchemy models
    qr.py         signed rotating tokens
    geo_face.py   haversine distance, descriptor checks
    cli.py        create-admin, seed-demo
  alembic/        migrations
  tests/
frontend/
  src/
    pages/        student/, teacher/, admin/, plus shared pages
    components/   UI kit, app shell, QR scanner, face capture
    lib/          API client, auth, queries, face and geo helpers
docs/
```

## History

This is a full rewrite of an earlier Firebase version. It is kept at the [`legacy-v1`](https://github.com/Iampranjaldubey/Presen_Sync/tree/legacy-v1) tag.
