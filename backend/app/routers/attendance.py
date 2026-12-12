import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import audit, qr
from app.config import get_settings
from app.db import get_db
from app.deps import require_admin, require_student
from app.geo_face import descriptor_distance, haversine_m, valid_descriptor
from app.models import (
    AttendanceMethod,
    AttendanceRecord,
    ClassSession,
    Course,
    Enrollment,
    FaceProfile,
    User,
    utcnow,
)
from app.ratelimit import client_ip, limiter
from app.routers.sessions import is_live
from app.schemas import (
    CheckInIn,
    CheckInOut,
    FaceIn,
    MeOut,
    MyAttendance,
    MyAttendanceItem,
    MyCourseSummary,
)

router = APIRouter(tags=["attendance"])


def _reject(code: int, message: str) -> HTTPException:
    return HTTPException(code, detail=message)


# ---------- face enrollment ----------


@router.put("/me/face", response_model=MeOut)
def enroll_face(body: FaceIn, user: User = Depends(require_student), db: Session = Depends(get_db)):
    """Store the student's reference face. Replacing it needs an admin reset, so a
    student cannot swap in someone else's face after enrolling."""
    if not valid_descriptor(body.descriptor):
        raise _reject(status.HTTP_422_UNPROCESSABLE_CONTENT, "Face data is not valid")
    if user.face is not None:
        raise _reject(status.HTTP_409_CONFLICT, "Your face is already registered. Ask an admin to reset it.")
    user.face = FaceProfile(descriptor=list(body.descriptor))
    audit.record(db, user.id, "face.enrolled", str(user.id))
    db.commit()
    return user


@router.delete("/admin/users/{user_id}/face", status_code=status.HTTP_204_NO_CONTENT)
def reset_face(user_id: uuid.UUID, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    face = db.get(FaceProfile, user_id)
    if face is None:
        raise _reject(status.HTTP_404_NOT_FOUND, "This user has no registered face")
    db.delete(face)
    audit.record(db, admin.id, "face.reset", str(user_id))
    db.commit()


# ---------- check-in ----------


@router.post("/attendance/check-in", response_model=CheckInOut, status_code=status.HTTP_201_CREATED)
def check_in(body: CheckInIn, request: Request, user: User = Depends(require_student), db: Session = Depends(get_db)):
    """Mark the student present. Every check runs here, on the server:

    1. QR token signature and freshness
    2. Session is live and the student is enrolled
    3. Location inside the geofence, if the session has one
    4. Face matches the enrolled descriptor, if the session requires it
    5. One record per student per session, enforced by a unique constraint
    """
    settings = get_settings()
    limiter.hit(f"checkin:{user.id}", settings.checkin_rate_limit_per_minute)

    try:
        session_id = qr.verify(body.token)
    except qr.ExpiredToken:
        raise _reject(status.HTTP_400_BAD_REQUEST, "This QR code has expired. Scan the current one.") from None
    except qr.InvalidToken:
        raise _reject(status.HTTP_400_BAD_REQUEST, "This is not a valid PresenSync code") from None

    s = db.get(ClassSession, session_id)
    if s is None or db.get(Enrollment, (s.course_id, user.id)) is None:
        raise _reject(status.HTTP_403_FORBIDDEN, "You are not enrolled in this course")
    if not is_live(s):
        raise _reject(status.HTTP_409_CONFLICT, "This session has ended")
    already = db.scalar(
        select(AttendanceRecord.id).where(AttendanceRecord.session_id == s.id, AttendanceRecord.student_id == user.id)
    )
    if already is not None:
        raise _reject(status.HTTP_409_CONFLICT, "You are already marked present for this session")

    distance = None
    if s.latitude is not None and s.longitude is not None:
        if body.latitude is None or body.longitude is None:
            raise _reject(status.HTTP_400_BAD_REQUEST, "Location is required for this session")
        if body.accuracy_m is not None and body.accuracy_m > settings.max_gps_accuracy_m:
            raise _reject(
                status.HTTP_400_BAD_REQUEST,
                f"Your location is too imprecise ({body.accuracy_m:.0f} m). Move near a window and retry.",
            )
        distance = haversine_m(s.latitude, s.longitude, body.latitude, body.longitude)
        if distance > s.radius_m:
            raise _reject(
                status.HTTP_403_FORBIDDEN,
                f"You are {distance:.0f} m from the classroom. Check-in works within {s.radius_m} m.",
            )

    face_distance = None
    if s.require_face:
        if user.face is None:
            raise _reject(status.HTTP_412_PRECONDITION_FAILED, "Register your face before checking in")
        if body.face_descriptor is None or not valid_descriptor(body.face_descriptor):
            raise _reject(status.HTTP_400_BAD_REQUEST, "Face scan is required for this session")
        face_distance = descriptor_distance(user.face.descriptor, body.face_descriptor)
        if face_distance > settings.face_match_threshold:
            audit.record(db, user.id, "attendance.face_mismatch", str(s.id), distance=round(face_distance, 3))
            db.commit()
            raise _reject(status.HTTP_403_FORBIDDEN, "Your face did not match the registered one")

    record = AttendanceRecord(
        session_id=s.id,
        student_id=user.id,
        method=AttendanceMethod.qr,
        distance_m=round(distance, 1) if distance is not None else None,
        face_distance=round(face_distance, 4) if face_distance is not None else None,
        ip_address=client_ip(request)[:45],
    )
    db.add(record)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _reject(status.HTTP_409_CONFLICT, "You are already marked present for this session") from None

    return CheckInOut(
        session_id=s.id,
        course_code=s.course.code,
        course_name=s.course.name,
        session_title=s.title,
        marked_at=record.marked_at,
        distance_m=record.distance_m,
    )


# ---------- student history ----------


@router.get("/me/attendance", response_model=MyAttendance)
def my_attendance(user: User = Depends(require_student), db: Session = Depends(get_db)):
    now = utcnow()
    courses = db.scalars(
        select(Course)
        .join(Enrollment, Enrollment.course_id == Course.id)
        .where(Enrollment.student_id == user.id)
        .order_by(Course.code)
    ).all()
    course_ids = [c.id for c in courses]

    # A lecture counts toward the total once it has ended, or as soon as the student is marked
    # present. An open lecture the student hasn't checked into yet doesn't count as an absence.
    attended_ids = set(
        db.scalars(
            select(AttendanceRecord.session_id)
            .join(ClassSession, ClassSession.id == AttendanceRecord.session_id)
            .where(AttendanceRecord.student_id == user.id, ClassSession.course_id.in_(course_ids))
        )
    )
    counted = select(ClassSession).where(
        ClassSession.course_id.in_(course_ids),
        ClassSession.starts_at <= now,
        or_(ClassSession.ends_at <= now, ClassSession.id.in_(attended_ids)),
    )
    sessions = db.scalars(counted.order_by(ClassSession.starts_at.desc())).all()
    totals: dict = {}
    attended: dict = {}
    for s in sessions:
        totals[s.course_id] = totals.get(s.course_id, 0) + 1
        if s.id in attended_ids:
            attended[s.course_id] = attended.get(s.course_id, 0) + 1
    summaries = [
        MyCourseSummary(
            course_id=c.id,
            course_code=c.code,
            course_name=c.name,
            attended=attended.get(c.id, 0),
            total=totals.get(c.id, 0),
            percent=round(100 * attended.get(c.id, 0) / totals[c.id], 1) if totals.get(c.id) else 0.0,
        )
        for c in courses
    ]

    recent_sessions = sessions[:30]
    marks = {
        r.session_id: r.marked_at
        for r in db.scalars(
            select(AttendanceRecord).where(
                AttendanceRecord.student_id == user.id,
                AttendanceRecord.session_id.in_([s.id for s in recent_sessions]),
            )
        )
    }
    recent = [
        MyAttendanceItem(
            session_id=s.id,
            course_code=s.course.code,
            session_title=s.title,
            starts_at=s.starts_at,
            present=s.id in marks,
            marked_at=marks.get(s.id),
        )
        for s in recent_sessions
    ]
    return MyAttendance(courses=summaries, recent=recent)
