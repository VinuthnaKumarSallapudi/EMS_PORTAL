import enum
from datetime import date, datetime
from uuid import UUID as PyUUID

from sqlalchemy import Date, DateTime, Enum, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class LeaveStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class LeaveType(str, enum.Enum):
    PERSONAL = "personal"
    EMERGENCY = "emergency"
    TRIP = "trip"
    MEDICAL = "medical"
    OTHER = "other"


class LeaveRequest(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "leave_requests"

    employee_id: Mapped[PyUUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    planning_month: Mapped[date | None] = mapped_column(Date, nullable=True)
    leave_type: Mapped[str] = mapped_column(String(50), default=LeaveType.PERSONAL.value, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[LeaveStatus] = mapped_column(
        Enum(
            LeaveStatus,
            name="leave_status",
            values_callable=lambda enum_cls: [item.value for item in enum_cls],
        ),
        default=LeaveStatus.PENDING,
        nullable=False,
    )
    reviewed_by: Mapped[PyUUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    review_comment: Mapped[str | None] = mapped_column(String(255))

    employee = relationship("User", back_populates="leave_requests", foreign_keys=[employee_id])
    reviewer = relationship("User", back_populates="reviewed_leave_requests", foreign_keys=[reviewed_by])
