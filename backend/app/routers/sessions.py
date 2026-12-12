import csv
import io
import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import audit, qr
from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user, get_owned_course, require_teacher
from app.models import (
    AttendanceMethod,
    AttendanceRecord,
    ClassSession,
    Course,
    Enrollment,
    Role,
    SessionStatus,
    User,
    utcnow,
)
from app.routers.courses import get_visible_course
from app.schemas import CourseReport, QrOut, SessionAttendanceRow, SessionIn, SessionOut, StudentReportRow

router = APIRouter(tags=["sessions"])


def is_live(s: ClassSession) -> bool:
    return s.status == SessionStatus.active and s.starts_at <= utcnow() < s.ends_at


def session_out(db: Session, s: ClassSession) -> SessionOut:
    present = db.scalar(select(func.count()).where(AttendanceRecord.session_id == s.id)) or 0
    enrolled = db.scalar(select(func.count()).where(Enrollment.course_id == s.course_id)) or 0
    return SessionOut(
        id=s.id,
        course_id=s.course_id,
        course_code=s.course.code,
        course_name=s.course.name,
        title=s.title,
        starts_at=s.starts_at,
        ends_at=s.ends_at,
        is_live=is_live(s),
        latitude=s.latitude,
        longitude=s.longitude,
        radius_m=s.radius_m,
        require_face=s.require_face,
        present_count=present,
        enrolled_count=enrolled,
    )


def get_owned_session(session_id: uuid.UUID, user: User, db: Session) -> ClassSession:
    s = db.get(ClassSession, session_id)
    if s is None or (user.role != Role.admin and s.course.teacher_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Session not found")
    return s


# ---------- teacher ----------


@router.post("/courses/{course_id}/sessions", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
def start_session(
    course_id: uuid.UUID, body: SessionIn, user: User = Depends(require_teacher), db: Session = Depends(get_db)
):
    course = get_owned_course(course_id, user, db)
    live = db.scalars(
        select(ClassSession).where(ClassSession.course_id == course.id, ClassSession.status == SessionStatus.active)
    ).all()
    if any(is_live(s) for s in live):
        raise HTTPException(status.HTTP_409_CONFLICT, detail="This course already has a live session")

    now = utcnow()
    s = ClassSession(
        course_id=course.id,
        title=body.title.strip(),
        starts_at=now,
        ends_at=now + timedelta(minutes=body.duration_minutes),
        latitude=body.latitude,
        longitude=body.longitude,
        radius_m=body.radius_m or get_settings().default_geofence_radius_m,
        require_face=body.require_face,
    )
    db.add(s)
    db.flush()
    audit.record(db, user.id, "session.started", str(s.id), course=course.code)
    db.commit()
    return session_out(db, s)


@router.get("/courses/{course_id}/sessions", response_model=list[SessionOut])
def list_sessions(course_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    course = get_visible_course(course_id, user, db)
    rows = db.scalars(
        select(ClassSession).where(ClassSession.course_id == course.id).order_by(ClassSession.starts_at.desc())
    )
    return [session_out(db, s) for s in rows]


@router.get("/sessions/live", response_model=list[SessionOut])
def live_sessions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Live sessions in courses the user teaches or attends."""
    q = (
        select(ClassSession)
        .join(Course)
        .where(ClassSession.status == SessionStatus.active, ClassSession.ends_at > utcnow())
    )
    if user.role == Role.student:
        q = q.join(Enrollment, Enrollment.course_id == Course.id).where(Enrollment.student_id == user.id)
    elif user.role == Role.teacher:
        q = q.where(Course.teacher_id == user.id)
    return [session_out(db, s) for s in db.scalars(q.order_by(ClassSession.starts_at))]


@router.get("/sessions/{session_id}", response_model=SessionOut)
def get_session(session_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    return session_out(db, get_owned_session(session_id, user, db))


@router.post("/sessions/{session_id}/close", response_model=SessionOut)
def close_session(session_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    s = get_owned_session(session_id, user, db)
    if s.status == SessionStatus.active:
        s.status = SessionStatus.closed
        s.ends_at = min(s.ends_at, utcnow())
        audit.record(db, user.id, "session.closed", str(s.id))
        db.commit()
    return session_out(db, s)


@router.get("/sessions/{session_id}/qr", response_model=QrOut)
def session_qr(session_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    s = get_owned_session(session_id, user, db)
    if not is_live(s):
        raise HTTPException(status.HTTP_409_CONFLICT, detail="This session has ended")
    token, expires_in = qr.issue(s.id)
    return QrOut(token=token, expires_in=expires_in, rotation_seconds=get_settings().qr_rotation_seconds)


@router.get("/sessions/{session_id}/attendance", response_model=list[SessionAttendanceRow])
def session_attendance(session_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    s = get_owned_session(session_id, user, db)
    records = {r.student_id: r for r in db.scalars(select(AttendanceRecord).where(AttendanceRecord.session_id == s.id))}
    students = db.scalars(
        select(User)
        .join(Enrollment, Enrollment.student_id == User.id)
        .where(Enrollment.course_id == s.course_id)
        .order_by(User.full_name)
    ).all()
    # Include anyone marked present who has since left the course.
    known = {u.id for u in students}
    students += [r.student for sid, r in records.items() if sid not in known]

    rows = []
    for u in students:
        r = records.get(u.id)
        rows.append(
            SessionAttendanceRow(
                student=u,
                present=r is not None,
                method=r.method if r else None,
                marked_at=r.marked_at if r else None,
                distance_m=r.distance_m if r else None,
                face_distance=r.face_distance if r else None,
            )
        )
    return rows


@router.put("/sessions/{session_id}/attendance/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
def mark_manually(
    session_id: uuid.UUID, student_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)
):
    s = get_owned_session(session_id, user, db)
    if db.get(Enrollment, (s.course_id, student_id)) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Student is not enrolled in this course")
    db.add(
        AttendanceRecord(session_id=s.id, student_id=student_id, method=AttendanceMethod.manual, marked_by_id=user.id)
    )
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return  # already present; PUT is idempotent
    audit.record(db, user.id, "attendance.manual_mark", str(s.id), student_id=str(student_id))
    db.commit()


@router.delete("/sessions/{session_id}/attendance/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
def unmark(
    session_id: uuid.UUID, student_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)
):
    s = get_owned_session(session_id, user, db)
    record = db.scalar(
        select(AttendanceRecord).where(AttendanceRecord.session_id == s.id, AttendanceRecord.student_id == student_id)
    )
    if record is not None:
        db.delete(record)
        audit.record(db, user.id, "attendance.removed", str(s.id), student_id=str(student_id))
        db.commit()


# ---------- reports ----------


def _report(db: Session, course: Course) -> CourseReport:
    sessions = db.scalars(
        select(ClassSession)
        # Only finished lectures count, so an open one doesn't drag rates down mid-check-in.
        .where(ClassSession.course_id == course.id, ClassSession.ends_at <= utcnow())
        .order_by(ClassSession.starts_at.desc())
    ).all()
    total = len(sessions)
    held = {s.id for s in sessions}
    attended: dict[uuid.UUID, list[uuid.UUID]] = {}
    for student_id, session_id in db.execute(
        select(AttendanceRecord.student_id, AttendanceRecord.session_id)
        .join(ClassSession, ClassSession.id == AttendanceRecord.session_id)
        .where(ClassSession.course_id == course.id)
    ):
        if session_id in held:
            attended.setdefault(student_id, []).append(session_id)
    students = db.scalars(
        select(User)
        .join(Enrollment, Enrollment.student_id == User.id)
        .where(Enrollment.course_id == course.id)
        .order_by(User.full_name)
    ).all()
    rows = [
        StudentReportRow(
            student=u,
            attended=len(attended.get(u.id, [])),
            total=total,
            percent=round(100 * len(attended.get(u.id, [])) / total, 1) if total else 0.0,
            attended_session_ids=attended.get(u.id, []),
        )
        for u in students
    ]
    avg = round(sum(r.percent for r in rows) / len(rows), 1) if rows else 0.0
    return CourseReport(
        course_id=course.id,
        total_sessions=total,
        average_percent=avg,
        rows=rows,
        sessions=[session_out(db, s) for s in sessions],
    )


@router.get("/courses/{course_id}/report", response_model=CourseReport)
def course_report(course_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    return _report(db, get_owned_course(course_id, user, db))


def _csv_cell(value: object) -> str:
    # Stop spreadsheet apps from running cell contents as formulas.
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


@router.get("/courses/{course_id}/report.csv")
def course_report_csv(course_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    course = get_owned_course(course_id, user, db)
    report = _report(db, course)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Name", "Roll no", "Email", "Attended", "Sessions", "Percent"])
    for r in report.rows:
        writer.writerow(
            [
                _csv_cell(v)
                for v in (r.student.full_name, r.student.roll_no, r.student.email, r.attended, r.total, r.percent)
            ]
        )
    filename = f"{course.code}-attendance.csv".replace(" ", "_")
    return Response(
        buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
