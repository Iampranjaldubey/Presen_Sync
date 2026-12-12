import uuid
from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Course, Role, User
from app.security import decode_access_token

_bearer = HTTPBearer(auto_error=False)

_UNAUTHORIZED = HTTPException(
    status.HTTP_401_UNAUTHORIZED,
    detail="Not authenticated",
    headers={"WWW-Authenticate": "Bearer"},
)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if creds is None:
        raise _UNAUTHORIZED
    try:
        payload = decode_access_token(creds.credentials)
        user_id = uuid.UUID(payload["sub"])
    except (jwt.InvalidTokenError, ValueError):
        raise _UNAUTHORIZED from None
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise _UNAUTHORIZED
    return user


def require_roles(*roles: Role) -> Callable[..., User]:
    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="You do not have access to this")
        return user

    return checker


require_admin = require_roles(Role.admin)
require_teacher = require_roles(Role.teacher, Role.admin)
require_student = require_roles(Role.student)


def get_owned_course(course_id: uuid.UUID, user: User, db: Session) -> Course:
    """Load a course the current teacher owns. Admins may access any course."""
    course = db.get(Course, course_id)
    if course is None or (user.role != Role.admin and course.teacher_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Course not found")
    return course
