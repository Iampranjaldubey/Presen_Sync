import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import audit
from app.db import get_db
from app.deps import require_admin
from app.models import AttendanceRecord, AuditLog, ClassSession, Course, RefreshToken, Role, User, utcnow
from app.schemas import AdminStats, AdminUserCreate, AdminUserUpdate, AuditOut, UserOut, UserPage
from app.security import hash_password

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/stats", response_model=AdminStats)
def stats(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    counts = dict(db.execute(select(User.role, func.count()).group_by(User.role)).all())
    week_ago = utcnow() - timedelta(days=7)
    return AdminStats(
        students=counts.get(Role.student, 0),
        teachers=counts.get(Role.teacher, 0),
        admins=counts.get(Role.admin, 0),
        courses=db.scalar(select(func.count()).select_from(Course)) or 0,
        sessions_last_7_days=db.scalar(
            select(func.count()).select_from(ClassSession).where(ClassSession.starts_at >= week_ago)
        )
        or 0,
        checkins_last_7_days=db.scalar(
            select(func.count()).select_from(AttendanceRecord).where(AttendanceRecord.marked_at >= week_ago)
        )
        or 0,
    )


@router.get("/users", response_model=UserPage)
def list_users(
    q: str | None = Query(default=None, max_length=100),
    role: Role | None = None,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=25, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = select(User)
    if q:
        like = f"%{q.lower()}%"
        query = query.where(or_(func.lower(User.full_name).like(like), User.email.like(like)))
    if role:
        query = query.where(User.role == role)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(query.order_by(User.created_at.desc()).offset(offset).limit(limit)).all()
    return UserPage(items=list(items), total=total)


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(body: AdminUserCreate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = User(
        email=body.email.lower(),
        full_name=body.full_name,
        roll_no=body.roll_no,
        role=body.role,
        password_hash=hash_password(body.password),
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, detail="An account with this email exists") from None
    audit.record(db, admin.id, "user.created", str(user.id), email=user.email, role=user.role.value)
    db.commit()
    return user


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: uuid.UUID,
    body: AdminUserUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="You cannot change your own account here")

    changes = body.model_dump(exclude_unset=True)
    if "role" in changes and changes["role"] != user.role:
        audit.record(db, admin.id, "user.role_changed", str(user.id), old=user.role.value, new=changes["role"].value)
        user.role = changes["role"]
    if "is_active" in changes and changes["is_active"] != user.is_active:
        user.is_active = changes["is_active"]
        audit.record(db, admin.id, "user.activated" if user.is_active else "user.deactivated", str(user.id))
        if not user.is_active:
            for t in db.scalars(
                select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
            ):
                t.revoked_at = utcnow()
    db.commit()
    return user


@router.get("/audit", response_model=list[AuditOut])
def audit_log(
    limit: int = Query(default=50, ge=1, le=200),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit))
    return [
        AuditOut(
            id=r.id,
            actor_name=r.actor.full_name if r.actor else None,
            action=r.action,
            target=r.target,
            details=r.details or {},
            created_at=r.created_at,
        )
        for r in rows
    ]
