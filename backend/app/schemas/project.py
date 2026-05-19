from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.project import ProjectStatus
from app.schemas.common import ORMModel


class ProjectMemberSummary(ORMModel):
    id: UUID
    name: str
    email: str
    team_id: UUID | None


class ProjectCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: str | None = None
    team_id: UUID | None = None
    member_ids: list[UUID] = Field(default_factory=list)
    progress: int = Field(default=0, ge=0, le=100)
    status: ProjectStatus = ProjectStatus.ONGOING


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = None
    team_id: UUID | None = None
    member_ids: list[UUID] | None = None
    progress: int | None = Field(default=None, ge=0, le=100)
    status: ProjectStatus | None = None


class ProjectRead(ORMModel):
    id: UUID
    name: str
    description: str | None
    team_id: UUID | None
    progress: int
    status: ProjectStatus
    created_by: UUID | None
    member_ids: list[UUID]
    members: list[ProjectMemberSummary]
    is_deleted: bool
    created_at: datetime
    updated_at: datetime


class ProjectListResponse(BaseModel):
    items: list[ProjectRead]
    total: int
    skip: int
    limit: int
