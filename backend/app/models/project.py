import enum
from uuid import UUID as PyUUID

from sqlalchemy import Enum, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import SoftDeleteMixin, TimestampMixin, UUIDPrimaryKeyMixin


class ProjectStatus(str, enum.Enum):
    ONGOING = "ongoing"
    COMPLETED = "completed"


class Project(UUIDPrimaryKeyMixin, TimestampMixin, SoftDeleteMixin, Base):
    __tablename__ = "projects"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    team_id: Mapped[PyUUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("teams.id", ondelete="SET NULL"))
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[ProjectStatus] = mapped_column(
        Enum(
            ProjectStatus,
            name="project_status",
            values_callable=lambda enum_cls: [item.value for item in enum_cls],
        ),
        default=ProjectStatus.ONGOING,
        nullable=False,
    )
    created_by: Mapped[PyUUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"))

    team = relationship("Team", back_populates="projects")
    created_by_user = relationship("User", back_populates="created_projects")
    notifications = relationship("Notification", back_populates="related_project")
    project_members = relationship("ProjectMember", back_populates="project", cascade="all, delete-orphan")
    messages = relationship("Message", back_populates="project")

    @property
    def member_ids(self) -> list[PyUUID]:
        return [membership.user_id for membership in self.project_members]

    @property
    def members(self):
        return [membership.user for membership in self.project_members if membership.user]
