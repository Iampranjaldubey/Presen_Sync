"""Signed, rotating QR tokens.

A token names a session and a time window. It is valid for the window it was
issued in and the one before, so a code scanned right as it rotates still
works. Tokens are not stored; the server recomputes the signature to verify.
"""

import base64
import hashlib
import hmac
import time
import uuid

from app.config import get_settings


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _sign(session_id: uuid.UUID, window: int) -> str:
    key = get_settings().qr_signing_secret.encode()
    mac = hmac.new(key, f"{session_id}:{window}".encode(), hashlib.sha256).digest()
    return _b64(mac[:16])


def current_window(now: float | None = None) -> int:
    return int((now if now is not None else time.time()) // get_settings().qr_rotation_seconds)


def issue(session_id: uuid.UUID, now: float | None = None) -> tuple[str, int]:
    """Return (token, seconds until it rotates)."""
    now = now if now is not None else time.time()
    rotation = get_settings().qr_rotation_seconds
    window = current_window(now)
    token = f"ps1.{_b64(session_id.bytes)}.{window}.{_sign(session_id, window)}"
    expires_in = int(rotation - (now % rotation)) or rotation
    return token, expires_in


class InvalidToken(Exception):
    pass


class ExpiredToken(InvalidToken):
    pass


def verify(token: str, now: float | None = None) -> uuid.UUID:
    try:
        prefix, sid, window_s, sig = token.strip().split(".")
        if prefix != "ps1":
            raise ValueError
        session_id = uuid.UUID(bytes=_unb64(sid))
        window = int(window_s)
    except (ValueError, TypeError):
        raise InvalidToken from None

    if not hmac.compare_digest(sig, _sign(session_id, window)):
        raise InvalidToken
    if current_window(now) - window not in (0, 1):
        raise ExpiredToken
    return session_id
