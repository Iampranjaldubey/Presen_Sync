# Security

## What PresenSync defends against

| Attempt | What stops it |
|---|---|
| Photo of the QR code sent to a group chat | The token expires after 15 to 30 seconds. The location check also fails away from the room |
| Making up a QR code from a known session ID | The token carries an HMAC signature made with a server-only secret |
| Checking in from home | The geofence check. Readings less precise than 150 m are refused, so a vague position can't pass |
| A friend checking in with your phone or account | The face match against the descriptor enrolled for that account, plus a blink |
| Holding up a printed photo | The blink check in the browser |
| Registering a friend's face after enrolling your own | A face can be enrolled once. Only an admin can reset it, and the reset is audited |
| Marking twice, or racing two requests | `UNIQUE(session_id, student_id)` in the database |
| Signing up as a teacher or admin | Public sign-up always creates a student. Any `role` field in the request is ignored |
| Seeing other courses | Every course and session query is scoped to the owner, the enrolled students or an admin. Anything else gets a 404, so IDs can't be probed |
| Password guessing | Argon2id hashes, 10 attempts per minute per IP and per email, and the same error for a wrong password and an unknown email |
| Stolen refresh token | Tokens are single-use. Reusing one revokes every session for that user |
| Formula injection in CSV exports | Cells starting with `= + - @` are prefixed with `'` |
| Leaking internals in errors | Unhandled exceptions are logged and return a generic 500 |

## Known limits

These are real gaps. They are documented so nobody mistakes the checks for something stronger.

- **GPS can be spoofed** with developer tools or a mock-location app. The geofence stops casual cheating, not a determined student. Stronger options are classroom Wi-Fi BSSID checks or BLE beacons, which need native apps or hardware.
- **The face descriptor comes from the client.** A modified client could replay a descriptor captured earlier, for example a friend's. The blink check runs in the browser, so it doesn't stop a modified client either. Server-side liveness would need the server to receive video frames, which conflicts with the "no photos leave the phone" design. The server stores `face_distance` on every record and audits mismatches, so unusual patterns can be reviewed.
- **The rate limiter is in memory.** It works for one API instance. Running several needs Redis or similar.
- **Rate limits by IP** depend on the proxy setup. Set `FORWARDED_ALLOW_IPS` to your proxy's address. With `*`, a client that can reach the API directly could spoof `X-Forwarded-For`. The IP is used only for rate limiting and stored on attendance rows as a hint, never for access decisions.
- **The refresh token is in `localStorage`**, so an XSS bug could steal it. The app renders no user HTML and React escapes output. An HTTP-only cookie would be stronger, but needs the API and web app on the same site or careful SameSite and CSRF handling.

## Privacy

- No images or video are uploaded. The server stores a 128-number face descriptor per student.
- Location is sent once per check-in. The server stores only the computed distance from the room, not the coordinates.
- Teachers see a student's check-in time, distance and how the mark was made. They never see the face data.

## Secrets

`JWT_SECRET` and `QR_SIGNING_SECRET` must each be at least 32 characters, and the API refuses to start otherwise. Generate them with `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` and keep them in your host's secret settings, never in git.

- Rotating `JWT_SECRET` signs everyone out after their current access token expires.
- Rotating `QR_SIGNING_SECRET` invalidates the codes on screen at that moment.

## Reporting a problem

Open a GitHub issue without exploit details and ask for a private contact, or use GitHub's private vulnerability reporting if it's enabled on the repository.
