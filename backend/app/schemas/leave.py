from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.leave_request import LeaveStatus, LeaveType
from app.schemas.common import ORMModel


class LeaveCreate(BaseModel):
    start_date: date
    end_date: date
    leave_type: LeaveType
    reason: str = Field(min_length=3, max_length=1000)


class LeaveSheetDayCreate(BaseModel):
    date: date
    leave_type: LeaveType
    reason: str = Field(min_length=3, max_length=1000)


class LeaveSheetSubmit(BaseModel):
    days: list[LeaveSheetDayCreate] = Field(min_length=1, max_length=31)


class LeaveDecision(BaseModel):
    review_comment: str | None = Field(default=None, max_length=255)


class LeaveRead(ORMModel):
    id: UUID
    employee_id: UUID
    start_date: date
    end_date: date
    planning_month: date | None
    leave_type: str
    reason: str
    status: LeaveStatus
    reviewed_by: UUID | None
    reviewed_at: datetime | None
    review_comment: str | None
    created_at: datetime
    updated_at: datetime


class LeaveAdminRead(LeaveRead):
    employee_name: str
    employee_email: str


class LeaveListResponse(BaseModel):
    items: list[LeaveRead]


class LeaveAdminListResponse(BaseModel):
    items: list[LeaveAdminRead]


class LeavePlanningSheetRead(BaseModel):
    window_open: bool
    window_start: datetime
    window_end: datetime
    target_month: date
    target_month_label: str
    days_in_target_month: int
    items: list[LeaveRead]
