from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.models.notification import NotificationType
from app.schemas.common import ORMModel


class NotificationRead(ORMModel):
    id: UUID
    user_id: UUID
    message: str
    type: NotificationType
    is_read: bool
    related_message_id: UUID | None
    related_project_id: UUID | None
    related_announcement_id: UUID | None
    created_at: datetime


class NotificationListResponse(BaseModel):
    items: list[NotificationRead]
    total: int
    skip: int
    limit: int

