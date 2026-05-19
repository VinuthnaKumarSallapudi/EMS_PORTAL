from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel, TimestampResponse


class TeamCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)


class TeamRead(TimestampResponse):
    name: str
    is_deleted: bool


class AssignEmployeesRequest(BaseModel):
    employee_ids: list[UUID]


class TeamListResponse(BaseModel):
    items: list[TeamRead]
    total: int
    skip: int
    limit: int

