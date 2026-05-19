from datetime import datetime, timedelta
from types import SimpleNamespace

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import IST, now_ist
from app.models.attendance import Attendance
from app.models.user import User


def _today_ist_range() -> tuple[datetime, datetime]:
    current = now_ist()
    start = current.replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=1)


def check_in(db: Session, user: User, work_summary: str) -> Attendance:
    open_record = db.scalar(
        select(Attendance).where(Attendance.employee_id == user.id, Attendance.check_out.is_(None))
    )
    if open_record:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You already have an active check-in")

    day_start, day_end = _today_ist_range()
    existing_today = db.scalar(
        select(Attendance).where(
            Attendance.employee_id == user.id,
            Attendance.check_in >= day_start,
            Attendance.check_in < day_end,
        )
    )
    if existing_today:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Attendance for today is already recorded")

    record = Attendance(
        employee_id=user.id,
        check_in=now_ist(),
        work_summary=work_summary.strip(),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def check_out(db: Session, user: User, completed: bool, incomplete_reason: str | None) -> Attendance:
    record = db.scalar(
        select(Attendance).where(Attendance.employee_id == user.id, Attendance.check_out.is_(None))
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No active check-in found")

    if not completed and not (incomplete_reason or "").strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a reason when the work is not completed",
        )

    record.check_out = now_ist()
    record.total_hours = round((record.check_out - record.check_in).total_seconds() / 3600, 2)
    record.completed = completed
    record.incomplete_reason = None if completed else incomplete_reason.strip()
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def get_my_attendance(db: Session, user: User) -> list[Attendance]:
    return db.scalars(
        select(Attendance).where(Attendance.employee_id == user.id).order_by(Attendance.check_in.desc())
    ).all()


def get_all_attendance(db: Session) -> list[SimpleNamespace]:
    rows = db.execute(
        select(Attendance, User.name, User.email)
        .join(User, User.id == Attendance.employee_id)
        .order_by(Attendance.check_in.desc())
    ).all()
    return [
        SimpleNamespace(
            id=attendance.id,
            employee_id=attendance.employee_id,
            check_in=attendance.check_in.astimezone(IST) if attendance.check_in else None,
            check_out=attendance.check_out.astimezone(IST) if attendance.check_out else None,
            total_hours=attendance.total_hours,
            work_summary=attendance.work_summary,
            completed=attendance.completed,
            incomplete_reason=attendance.incomplete_reason,
            created_at=attendance.created_at.astimezone(IST) if attendance.created_at else None,
            updated_at=attendance.updated_at.astimezone(IST) if attendance.updated_at else None,
            employee_name=employee_name,
            employee_email=employee_email,
        )
        for attendance, employee_name, employee_email in rows
    ]
