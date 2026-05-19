from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.notification import Notification, NotificationType


def create_notification(
    db: Session,
    *,
    user_id: UUID,
    message: str,
    notification_type: NotificationType,
    related_message_id: UUID | None = None,
    related_project_id: UUID | None = None,
    related_announcement_id: UUID | None = None,
) -> Notification:
    notification = Notification(
        user_id=user_id,
        message=message,
        type=notification_type,
        related_message_id=related_message_id,
        related_project_id=related_project_id,
        related_announcement_id=related_announcement_id,
    )
    db.add(notification)
    db.flush()
    return notification


def list_notifications(db: Session, user_id: UUID, skip: int, limit: int) -> tuple[list[Notification], int]:
    base_query = select(Notification).where(Notification.user_id == user_id).order_by(Notification.created_at.desc())
    items = db.scalars(base_query.offset(skip).limit(limit)).all()
    total = db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user_id)) or 0
    return items, total


def mark_notification_read(db: Session, notification: Notification) -> Notification:
    notification.is_read = True
    db.add(notification)
    db.flush()
    return notification


def mark_all_notifications_read(db: Session, user_id: UUID) -> int:
    notifications = db.scalars(
        select(Notification).where(Notification.user_id == user_id, Notification.is_read.is_(False))
    ).all()
    for notification in notifications:
        notification.is_read = True
        db.add(notification)
    db.flush()
    return len(notifications)
