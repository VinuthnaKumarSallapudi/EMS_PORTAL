from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


class AttendanceCheckInRequest(BaseModel):
    work_summary: str = Field(min_length=3, max_length=2000)


class AttendanceCheckOutRequest(BaseModel):
    completed: bool
    incomplete_reason: str | None = Field(default=None, max_length=2000)


class AttendanceRead(ORMModel):
    id: UUID
    employee_id: UUID
    check_in: datetime
    check_out: datetime | None
    total_hours: float | None
    work_summary: str | None
    completed: bool | None
    incomplete_reason: str | None
    created_at: datetime
    updated_at: datetime


class AttendanceAdminRead(AttendanceRead):
    employee_name: str
    employee_email: str


class AttendanceListResponse(BaseModel):
    items: list[AttendanceRead]


class AttendanceAdminListResponse(BaseModel):
    items: list[AttendanceAdminRead]
