from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class MessageCreate(BaseModel):
    receiver_id: UUID | None = None
    project_id: UUID | None = None
    message: str = Field(min_length=1)


class MessageRead(ORMModel):
    id: UUID
    sender_id: UUID
    receiver_id: UUID | None
    project_id: UUID | None
    message: str
    created_at: datetime


class MessageListResponse(BaseModel):
    items: list[MessageRead]
    total: int
    skip: int
    limit: int


class WebSocketMessage(BaseModel):
    receiver_id: UUID | None = None
    project_id: UUID | None = None
    message: str
