import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import audit
from app.db import get_db
from app.deps import get_current_user, get_owned_course, require_student, require_teacher
from app.models import Course, Enrollment, Role, User
from app.schemas import CourseIn, CourseOut, JoinIn, RosterEntry

router = APIRouter(prefix="/courses", tags=["courses"])

# No 0/O or 1/I/L, so codes read cleanly off a projector.
_JOIN_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def _join_code() -> str:
    return "".join(secrets.choice(_JOIN_ALPHABET) for _ in range(8))


def _out(db: Session, course: Course, viewer: User) -> CourseOut:
    count = db.scalar(select(func.count()).where(Enrollment.course_id == course.id)) or 0
    can_see_code = viewer.role == Role.admin or viewer.id == course.teacher_id
    return CourseOut(
        id=course.id,
        code=course.code,
        name=course.name,
        teacher_id=course.teacher_id,
        teacher_name=course.teacher.full_name,
        created_at=course.created_at,
        student_count=count,
        join_code=course.join_code if can_see_code else None,
    )


def get_visible_course(course_id: uuid.UUID, user: User, db: Session) -> Course:
    """A course the user teaches, is enrolled in, or any course for admins."""
    course = db.get(Course, course_id)
    if course is not None:
        if user.role == Role.admin or course.teacher_id == user.id:
            return course
        if db.get(Enrollment, (course_id, user.id)) is not None:
            return course
    raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Course not found")


@router.get("", response_model=list[CourseOut])
def list_courses(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = select(Course).order_by(Course.code)
    if user.role == Role.teacher:
        q = q.where(Course.teacher_id == user.id)
    elif user.role == Role.student:
        q = q.join(Enrollment, Enrollment.course_id == Course.id).where(Enrollment.student_id == user.id)
    return [_out(db, c, user) for c in db.scalars(q)]


@router.post("", response_model=CourseOut, status_code=status.HTTP_201_CREATED)
def create_course(body: CourseIn, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    course = Course(code=body.code.strip().upper(), name=body.name.strip(), teacher_id=user.id, join_code=_join_code())
    db.add(course)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, detail="You already have a course with this code") from None
    audit.record(db, user.id, "course.created", str(course.id), code=course.code)
    db.commit()
    return _out(db, course, user)


@router.get("/{course_id}", response_model=CourseOut)
def get_course(course_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _out(db, get_visible_course(course_id, user, db), user)


@router.patch("/{course_id}", response_model=CourseOut)
def update_course(
    course_id: uuid.UUID,
    body: CourseIn,
    user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    course = get_owned_course(course_id, user, db)
    course.code, course.name = body.code.strip().upper(), body.name.strip()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, detail="You already have a course with this code") from None
    return _out(db, course, user)


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_course(course_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    course = get_owned_course(course_id, user, db)
    audit.record(db, user.id, "course.deleted", str(course.id), code=course.code)
    db.delete(course)
    db.commit()


@router.post("/{course_id}/join-code", response_model=CourseOut)
def rotate_join_code(course_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    course = get_owned_course(course_id, user, db)
    course.join_code = _join_code()
    db.commit()
    return _out(db, course, user)


@router.post("/join", response_model=CourseOut)
def join_course(body: JoinIn, user: User = Depends(require_student), db: Session = Depends(get_db)):
    course = db.scalar(select(Course).where(Course.join_code == body.join_code.strip().upper()))
    if course is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="No course matches this code")
    if db.get(Enrollment, (course.id, user.id)) is None:
        db.add(Enrollment(course_id=course.id, student_id=user.id))
        db.commit()
    return _out(db, course, user)


@router.delete("/{course_id}/enrollment", status_code=status.HTTP_204_NO_CONTENT)
def leave_course(course_id: uuid.UUID, user: User = Depends(require_student), db: Session = Depends(get_db)):
    enrollment = db.get(Enrollment, (course_id, user.id))
    if enrollment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="You are not enrolled in this course")
    db.delete(enrollment)
    db.commit()


@router.get("/{course_id}/students", response_model=list[RosterEntry])
def roster(course_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    course = get_owned_course(course_id, user, db)
    rows = db.scalars(
        select(Enrollment)
        .join(User, User.id == Enrollment.student_id)
        .where(Enrollment.course_id == course.id)
        .order_by(User.full_name)
    )
    return [RosterEntry(student=e.student, enrolled_at=e.enrolled_at) for e in rows]


@router.delete("/{course_id}/students/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_student(
    course_id: uuid.UUID,
    student_id: uuid.UUID,
    user: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    course = get_owned_course(course_id, user, db)
    enrollment = db.get(Enrollment, (course.id, student_id))
    if enrollment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Student is not enrolled")
    db.delete(enrollment)
    audit.record(db, user.id, "course.student_removed", str(course.id), student_id=str(student_id))
    db.commit()
