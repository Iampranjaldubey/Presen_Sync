"""Management commands.

python -m app.cli create-admin --email admin@example.com --name "Ada Admin"
python -m app.cli seed-demo
"""

import argparse
import getpass
import sys

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Course, Enrollment, Role, User
from app.security import hash_password


def create_admin(email: str, name: str, password: str | None) -> None:
    password = password or getpass.getpass("Password (min 8 characters): ")
    if len(password) < 8:
        sys.exit("Password must be at least 8 characters")
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email.lower()))
        if user:
            user.role = Role.admin
            user.password_hash = hash_password(password)
            print(f"Updated {email} to admin")
        else:
            db.add(User(email=email.lower(), full_name=name, role=Role.admin, password_hash=hash_password(password)))
            print(f"Created admin {email}")
        db.commit()


DEMO_PASSWORD = "demo-password"  # noqa: S105  (public demo accounts only)
DEMO_STUDENTS = [
    ("Aarav Sharma", "21CS001"),
    ("Diya Patel", "21CS002"),
    ("Kabir Singh", "21CS003"),
    ("Meera Iyer", "21CS004"),
    ("Rohan Gupta", "21CS005"),
    ("Sara Khan", "21CS006"),
]


def seed_demo() -> None:
    """Create demo accounts and two courses. Safe to run more than once."""
    with SessionLocal() as db:

        def user(email: str, name: str, role: Role, roll: str | None = None) -> User:
            u = db.scalar(select(User).where(User.email == email))
            if u is None:
                u = User(
                    email=email, full_name=name, role=role, roll_no=roll, password_hash=hash_password(DEMO_PASSWORD)
                )
                db.add(u)
                db.flush()
            return u

        user("admin@presensync.dev", "Asha Admin", Role.admin)
        teacher = user("teacher@presensync.dev", "Prof. Nandini Rao", Role.teacher)
        students = [
            user(f"student{i}@presensync.dev", name, Role.student, roll)
            for i, (name, roll) in enumerate(DEMO_STUDENTS, start=1)
        ]

        for code, name, join in [
            ("CS301", "Operating Systems", "OSDEMO26"),
            ("CS305", "Computer Networks", "CNDEMO26"),
        ]:
            course = db.scalar(select(Course).where(Course.join_code == join))
            if course is None:
                course = Course(code=code, name=name, teacher_id=teacher.id, join_code=join)
                db.add(course)
                db.flush()
            for s in students:
                if db.get(Enrollment, (course.id, s.id)) is None:
                    db.add(Enrollment(course_id=course.id, student_id=s.id))
        db.commit()
    print(f"Demo data ready. Accounts use the password '{DEMO_PASSWORD}':")
    print("  admin@presensync.dev, teacher@presensync.dev, student1..6@presensync.dev")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("create-admin")
    a.add_argument("--email", required=True)
    a.add_argument("--name", default="Administrator")
    a.add_argument("--password", help="omit to be prompted")
    sub.add_parser("seed-demo")
    args = parser.parse_args()

    if args.cmd == "create-admin":
        create_admin(args.email, args.name, args.password)
    else:
        seed_demo()


if __name__ == "__main__":
    main()
