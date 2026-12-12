import uuid

from sqlalchemy.orm import Session

from app.models import AuditLog


def record(
    db: Session,
    actor_id: uuid.UUID | None,
    action: str,
    target: str | None = None,
    **details,
) -> None:
    """Add an audit entry to the current transaction. The caller commits."""
    db.add(AuditLog(actor_id=actor_id, action=action, target=target, details=details))
