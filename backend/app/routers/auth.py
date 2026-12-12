from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import audit
from app.config import get_settings
from app.db import get_db
from app.models import RefreshToken, Role, User, utcnow
from app.ratelimit import client_ip, limiter
from app.schemas import LoginIn, RefreshIn, SignupIn, TokenOut, UserOut
from app.security import (
    create_access_token,
    hash_password,
    hash_refresh_token,
    new_refresh_token,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _issue_tokens(db: Session, user: User) -> TokenOut:
    settings = get_settings()
    raw, digest = new_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=digest,
            expires_at=utcnow() + timedelta(days=settings.refresh_token_days),
        )
    )
    db.commit()
    return TokenOut(
        access_token=create_access_token(user.id, user.role),
        refresh_token=raw,
        expires_in=settings.access_token_minutes * 60,
    )


@router.post("/signup", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def signup(body: SignupIn, request: Request, db: Session = Depends(get_db)):
    """Public sign-up always creates a student. Teachers and admins are created by an admin."""
    limiter.hit(f"signup:{client_ip(request)}", get_settings().login_rate_limit_per_minute)
    user = User(
        email=body.email.lower(),
        full_name=body.full_name,
        roll_no=body.roll_no,
        password_hash=hash_password(body.password),
        role=Role.student,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, detail="An account with this email exists") from None
    return user


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    limiter.hit(f"login:{client_ip(request)}", settings.login_rate_limit_per_minute)
    limiter.hit(f"login:{body.email.lower()}", settings.login_rate_limit_per_minute)

    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not verify_password(body.password, user.password_hash if user else None) or not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Email or password is incorrect")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="This account is disabled")
    return _issue_tokens(db, user)


@router.post("/refresh", response_model=TokenOut)
def refresh(body: RefreshIn, db: Session = Depends(get_db)):
    """Exchange a refresh token for a new pair. Each refresh token works once."""
    token = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(body.refresh_token)))
    if token is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    if token.revoked_at is not None:
        # A used token came back: someone may have stolen it. Log the user out everywhere.
        for t in db.scalars(
            select(RefreshToken).where(RefreshToken.user_id == token.user_id, RefreshToken.revoked_at.is_(None))
        ):
            t.revoked_at = utcnow()
        audit.record(db, token.user_id, "auth.refresh_reuse")
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    user = db.get(User, token.user_id)
    if token.expires_at <= utcnow() or user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    token.revoked_at = utcnow()
    return _issue_tokens(db, user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(body: RefreshIn, db: Session = Depends(get_db)):
    token = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(body.refresh_token)))
    if token and token.revoked_at is None:
        token.revoked_at = utcnow()
        db.commit()
