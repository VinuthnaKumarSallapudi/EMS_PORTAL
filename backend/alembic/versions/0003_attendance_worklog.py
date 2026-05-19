"""add attendance worklog fields

Revision ID: 0003_attendance_worklog
Revises: 0002_leave_requests
Create Date: 2026-05-18 23:10:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0003_attendance_worklog"
down_revision: Union[str, None] = "0002_leave_requests"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("attendance", sa.Column("work_summary", sa.Text(), nullable=True))
    op.add_column("attendance", sa.Column("completed", sa.Boolean(), nullable=True))
    op.add_column("attendance", sa.Column("incomplete_reason", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("attendance", "incomplete_reason")
    op.drop_column("attendance", "completed")
    op.drop_column("attendance", "work_summary")
