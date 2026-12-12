# Architecture

```
 Browser (React SPA)                    API (FastAPI, stateless)             PostgreSQL
 ───────────────────                    ────────────────────────             ──────────
 TanStack Query cache  ── HTTPS/JSON ─▶ routers → SQLAlchemy session ──────▶ users, courses,
 access token in memory                 JWT auth dependency                  sessions, attendance,
 refresh token in localStorage          in-process rate limiter              audit_logs, …
 face-api + qr-scanner (lazy)           HMAC QR tokens (no storage)
```

In production the SPA is static files on a CDN or behind nginx, and the API is a single container. In the Docker setup, nginx serves the SPA and proxies `/api/*` to the API, so the browser sees one origin.

## Data model

```
users ─────────┬──< enrollments >──┬── courses ──< class_sessions ──< attendance_records
  │ 1:1        │                   │     │ teacher_id                    │ UNIQUE(session_id, student_id)
face_profiles  │                   └─────┘                               │ method: qr | manual
               ├──< refresh_tokens                                        │ distance_m, face_distance
               ├──< announcements (course_id NULL = everyone)
               └──< audit_logs
```

- **Roles** are `student`, `teacher` and `admin`, stored on the user. Public sign-up always creates a student. Only an admin can create teachers or change roles.
- **Attendance is a row, not a counter.** Present counts and percentages are computed with `COUNT(*)`, so they can't drift. The unique constraint on `(session_id, student_id)` makes double-marking impossible even under concurrent requests. A test sends five check-ins at the same time against Postgres and expects exactly one success.
- **Timestamps** are stored as `timestamptz` and always handled in UTC. A custom column type rejects naive datetimes.
- **Rates only count finished lectures.** A lecture that is still open isn't counted as an absence until it closes.

## Authentication

- Passwords are hashed with Argon2id. Login runs a dummy hash check for unknown emails, so response timing doesn't reveal which accounts exist.
- Access tokens are HS256 JWTs that last 30 minutes, with `sub`, `role`, `type` and `exp`. They live only in memory in the browser.
- Refresh tokens are 48 random bytes, stored as a SHA-256 hash and valid for 7 days. Each one works once: using it returns a new pair and revokes the old one. If a revoked token comes back, which is what happens when a stolen token is used after the real user refreshed, every session for that user is revoked and the event is audited.
- The client shares one refresh call between parallel requests that hit a 401, so a burst of requests doesn't burn through the rotation.
- Changing a password or disabling an account revokes all refresh tokens. A disabled user's access token stops working on the next request, because every request loads the user.

## QR tokens

`ps1.<session id, base64url>.<window>.<HMAC-SHA256(secret, "session:window"), first 16 bytes>`

`window` is `floor(unix_time / 15)`. The server accepts the current window and the one before, so a code is valid for 15 to 30 seconds. Nothing is stored: verification recomputes the HMAC with a constant-time comparison. The teacher's page fetches a new token just as the current one rotates.

## Face check

The browser loads three face-api models only when a face step starts: the tiny face detector, the 68-point landmarks and the recognition net. The face-api bundle is about 1.3 MB and the model weights about 7 MB, and the browser caches both.

1. **Liveness.** The eye aspect ratio from the landmarks has to go from open to closed and back. A still photo can't blink.
2. **Descriptor.** Four open-eye frames are averaged into one 128-float descriptor.
3. **Match on the server.** The server compares the descriptor with the student's enrolled one by Euclidean distance, with a threshold of 0.5, which is face-api's usual cut-off. The distance is stored on the attendance row so teachers can review borderline matches.

A student can enroll a face only once. Replacing it needs an admin, so a student can't register a friend's face later and hand over their phone.

## Frontend

- Routes are role-guarded by `RequireRole`. Every page behind sign-in is lazy-loaded, and the face and scanner bundles load only on the check-in and registration screens.
- All server data goes through TanStack Query hooks in `src/lib/queries.ts`, which share query keys so mutations invalidate exactly what changed. Live screens poll: the class list every 4 seconds, live sessions every 10 to 30.
- The design tokens are CSS variables in `src/index.css` with a light and a dark set. Surfaces are neutral graphite, and one green accent means "present" everywhere, from the register squares to the check-in confirmation.

## Decisions and trade-offs

| Decision | Why | Cost |
|---|---|---|
| Postgres instead of Firebase | Real constraints (unique attendance, foreign keys), testable locally and in CI, no vendor lock-in | A server to host |
| Face descriptors computed in the browser | No photos leave the device, no GPU on the server | A modified client could send a stored descriptor. See [security.md](security.md) |
| Polling instead of WebSockets | Simpler to host on free tiers and behind any proxy. A 4-second delay is fine for a class list | More requests during a live lecture |
| In-process rate limiter | No Redis to run | Limits are per instance. Running more than one instance needs a shared store |
| Stateless HMAC QR tokens | Nothing to store or clean up, and any instance can verify | Rotating `QR_SIGNING_SECRET` invalidates codes currently on screen |
