import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models import Role


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth ----------


class SignupIn(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    roll_no: str | None = Field(default=None, max_length=40)

    @field_validator("full_name", "roll_no")
    @classmethod
    def strip(cls, v: str | None) -> str | None:
        return v.strip() if v else v


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class RefreshIn(BaseModel):
    refresh_token: str = Field(max_length=200)


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"  # noqa: S105
    expires_in: int


# ---------- users ----------


class UserOut(ORM):
    id: uuid.UUID
    email: str
    full_name: str
    role: Role
    roll_no: str | None
    is_active: bool
    created_at: datetime


class MeOut(UserOut):
    has_face: bool


class MeUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    roll_no: str | None = Field(default=None, max_length=40)


class PasswordChangeIn(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class AdminUserCreate(SignupIn):
    role: Role = Role.student


class AdminUserUpdate(BaseModel):
    role: Role | None = None
    is_active: bool | None = None


class UserPage(BaseModel):
    items: list[UserOut]
    total: int


# ---------- courses ----------


class CourseIn(BaseModel):
    code: str = Field(min_length=2, max_length=20, pattern=r"^[A-Za-z0-9\- ]+$")
    name: str = Field(min_length=2, max_length=120)


class CourseOut(ORM):
    id: uuid.UUID
    code: str
    name: str
    teacher_id: uuid.UUID
    teacher_name: str
    created_at: datetime
    student_count: int = 0
    join_code: str | None = None  # only shown to the owning teacher or an admin


class JoinIn(BaseModel):
    join_code: str = Field(min_length=4, max_length=12)


class RosterEntry(BaseModel):
    student: UserOut
    enrolled_at: datetime


# ---------- announcements ----------


class AnnouncementIn(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    body: str = Field(min_length=1, max_length=4000)
    course_id: uuid.UUID | None = None


class AnnouncementOut(ORM):
    id: uuid.UUID
    title: str
    body: str
    course_id: uuid.UUID | None
    course_code: str | None = None
    author_name: str | None = None
    created_at: datetime


# ---------- admin ----------


class AuditOut(ORM):
    id: uuid.UUID
    actor_name: str | None
    action: str
    target: str | None
    details: dict
    created_at: datetime


class AdminStats(BaseModel):
    students: int
    teachers: int
    admins: int
    courses: int
    sessions_last_7_days: int
    checkins_last_7_days: int
