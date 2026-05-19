from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.announcement import Announcement
from app.models.notification import NotificationType
from app.models.user import User
from app.schemas.announcement import AnnouncementCreate
from app.services.notification_service import create_notification


def create_announcement(db: Session, payload: AnnouncementCreate, created_by: User) -> Announcement:
    announcement = Announcement(title=payload.title, message=payload.message, created_by=created_by.id)
    db.add(announcement)
    db.flush()

    recipients = db.scalars(select(User).where(User.is_deleted.is_(False), User.is_active.is_(True))).all()
    for recipient in recipients:
        create_notification(
            db,
            user_id=recipient.id,
            message=f"Announcement: {announcement.title}",
            notification_type=NotificationType.ANNOUNCEMENT,
            related_announcement_id=announcement.id,
        )

    db.commit()
    db.refresh(announcement)
    return announcement


def list_announcements(db: Session, skip: int, limit: int) -> tuple[list[Announcement], int]:
    query = select(Announcement).where(Announcement.is_deleted.is_(False)).order_by(Announcement.created_at.desc())
    items = db.scalars(query.offset(skip).limit(limit)).all()
    total = db.scalar(select(func.count()).select_from(Announcement).where(Announcement.is_deleted.is_(False))) or 0
    return items, total

