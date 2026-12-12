import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app import audit
from app.db import get_db
from app.deps import get_current_user, get_owned_course, require_teacher
from app.models import Announcement, Course, Enrollment, Role, User
from app.schemas import AnnouncementIn, AnnouncementOut

router = APIRouter(prefix="/announcements", tags=["announcements"])


def _out(a: Announcement, codes: dict[uuid.UUID, str]) -> AnnouncementOut:
    return AnnouncementOut(
        id=a.id,
        title=a.title,
        body=a.body,
        course_id=a.course_id,
        course_code=codes.get(a.course_id) if a.course_id else None,
        author_id=a.author_id,
        author_name=a.author.full_name if a.author else None,
        created_at=a.created_at,
    )


@router.get("", response_model=list[AnnouncementOut])
def list_announcements(limit: int = 50, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = select(Announcement).order_by(Announcement.created_at.desc()).limit(min(limit, 200))
    if user.role == Role.student:
        mine = select(Enrollment.course_id).where(Enrollment.student_id == user.id)
        q = q.where(or_(Announcement.course_id.is_(None), Announcement.course_id.in_(mine)))
    elif user.role == Role.teacher:
        mine = select(Course.id).where(Course.teacher_id == user.id)
        q = q.where(or_(Announcement.course_id.is_(None), Announcement.course_id.in_(mine)))
    items = list(db.scalars(q))
    ids = {a.course_id for a in items if a.course_id}
    codes = dict(db.execute(select(Course.id, Course.code).where(Course.id.in_(ids))).all()) if ids else {}
    return [_out(a, codes) for a in items]


@router.post("", response_model=AnnouncementOut, status_code=status.HTTP_201_CREATED)
def create_announcement(body: AnnouncementIn, user: User = Depends(require_teacher), db: Session = Depends(get_db)):
    codes: dict[uuid.UUID, str] = {}
    if body.course_id is None:
        if user.role != Role.admin:
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Only admins can post to everyone")
    else:
        course = get_owned_course(body.course_id, user, db)
        codes[course.id] = course.code
    a = Announcement(author_id=user.id, course_id=body.course_id, title=body.title, body=body.body)
    db.add(a)
    db.flush()
    audit.record(db, user.id, "announcement.created", str(a.id), title=a.title)
    db.commit()
    return _out(a, codes)


@router.delete("/{announcement_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_announcement(
    announcement_id: uuid.UUID, user: User = Depends(require_teacher), db: Session = Depends(get_db)
):
    a = db.get(Announcement, announcement_id)
    if a is None or (user.role != Role.admin and a.author_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Announcement not found")
    db.delete(a)
    db.commit()
