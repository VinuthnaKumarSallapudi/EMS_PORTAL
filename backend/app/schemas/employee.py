from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.models.user import UserRole
from app.schemas.common import ORMModel


class EmployeeCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    role: UserRole = UserRole.EMPLOYEE
    team_id: UUID | None = None


class EmployeeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    email: EmailStr | None = None
    role: UserRole | None = None
    team_id: UUID | None = None
    is_active: bool | None = None


class EmployeeRead(ORMModel):
    id: UUID
    name: str
    email: EmailStr
    role: UserRole
    team_id: UUID | None
    is_active: bool
    is_deleted: bool
    created_at: datetime
    updated_at: datetime


class EmployeeListResponse(BaseModel):
    items: list[EmployeeRead]
    total: int
    skip: int
    limit: int


class EmployeeCreateResponse(BaseModel):
    employee: EmployeeRead
    generated_password: str

