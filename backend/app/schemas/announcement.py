from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class AnnouncementCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    message: str = Field(min_length=2)


class AnnouncementRead(ORMModel):
    id: UUID
    title: str
    message: str
    created_by: UUID
    is_deleted: bool
    created_at: datetime
    updated_at: datetime


class AnnouncementListResponse(BaseModel):
    items: list[AnnouncementRead]
    total: int
    skip: int
    limit: int

