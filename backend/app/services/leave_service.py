from calendar import monthrange
from datetime import date, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import now_ist
from app.models.leave_request import LeaveRequest, LeaveStatus
from app.models.notification import NotificationType
from app.models.notification import Notification
from app.models.user import User, UserRole
from app.schemas.leave import LeaveCreate, LeavePlanningSheetRead, LeaveRead, LeaveSheetSubmit
from app.services.notification_service import create_notification

PLANNING_WINDOW_START_DAY = 20
PLANNING_WINDOW_END_DAY = 24


def _get_next_month_start(reference_date: date) -> date:
    return (reference_date.replace(day=28) + timedelta(days=4)).replace(day=1)


def _get_next_month_bounds(reference_date: date) -> tuple[date, date]:
    start = _get_next_month_start(reference_date)
    return start, start.replace(day=monthrange(start.year, start.month)[1])


def _get_planning_window(reference_dt: datetime) -> tuple[datetime, datetime]:
    window_start = reference_dt.replace(
        day=PLANNING_WINDOW_START_DAY,
        hour=0,
        minute=0,
        second=0,
        microsecond=0,
    )
    window_end = reference_dt.replace(
        day=PLANNING_WINDOW_END_DAY,
        hour=23,
        minute=59,
        second=59,
        microsecond=999999,
    )
    return window_start, window_end


def is_leave_planning_window_open(reference_dt: datetime | None = None) -> bool:
    current = reference_dt or now_ist()
    window_start, window_end = _get_planning_window(current)
    return window_start <= current <= window_end


def ensure_next_month_leave_sheet_notifications(db: Session) -> None:
    current = now_ist()
    if not is_leave_planning_window_open(current):
        return

    target_month_start, _ = _get_next_month_bounds(current.date())
    window_start, window_end = _get_planning_window(current)
    target_month_label = target_month_start.strftime("%B %Y")
    message = (
        f"Your {target_month_label} leave sheet is open. "
        f"Submit next month's planned leaves between {window_start.strftime('%d %b')} and {window_end.strftime('%d %b')} IST."
    )

    employees = db.scalars(
        select(User).where(
            User.role == UserRole.EMPLOYEE,
            User.is_deleted.is_(False),
            User.is_active.is_(True),
        )
    ).all()
    if not employees:
        return

    employee_ids = [employee.id for employee in employees]
    existing_ids = set(
        db.scalars(
            select(Notification.user_id).where(
                Notification.user_id.in_(employee_ids),
                Notification.type == NotificationType.SYSTEM,
                Notification.message == message,
            )
        ).all()
    )

    created_any = False
    for employee in employees:
        if employee.id in existing_ids:
            continue
        create_notification(
            db,
            user_id=employee.id,
            message=message,
            notification_type=NotificationType.SYSTEM,
        )
        created_any = True

    if created_any:
        db.commit()


def create_leave_request(db: Session, user: User, payload: LeaveCreate) -> LeaveRequest:
    if user.role != UserRole.EMPLOYEE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only employees can request leave")
    if payload.end_date < payload.start_date:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="End date must be on or after start date")

    leave_request = LeaveRequest(
        employee_id=user.id,
        start_date=payload.start_date,
        end_date=payload.end_date,
        leave_type=payload.leave_type.value,
        reason=payload.reason,
    )
    db.add(leave_request)

    admins = db.scalars(select(User).where(User.role == UserRole.ADMIN, User.is_deleted.is_(False), User.is_active.is_(True))).all()
    for admin in admins:
        create_notification(
            db,
            user_id=admin.id,
            message=f"New {payload.leave_type.value} leave request from {user.name} for {payload.start_date} to {payload.end_date}.",
            notification_type=NotificationType.SYSTEM,
        )

    db.commit()
    db.refresh(leave_request)
    return leave_request


def get_leave_planning_sheet(db: Session, user: User) -> LeavePlanningSheetRead:
    if user.role != UserRole.EMPLOYEE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only employees can access the leave sheet")

    ensure_next_month_leave_sheet_notifications(db)
    current = now_ist()
    window_start, window_end = _get_planning_window(current)
    target_month_start, _ = _get_next_month_bounds(current.date())
    items = db.scalars(
        select(LeaveRequest)
        .where(
            LeaveRequest.employee_id == user.id,
            LeaveRequest.planning_month == target_month_start,
        )
        .order_by(LeaveRequest.start_date.asc())
    ).all()
    return LeavePlanningSheetRead(
        window_open=is_leave_planning_window_open(current),
        window_start=window_start,
        window_end=window_end,
        target_month=target_month_start,
        target_month_label=target_month_start.strftime("%B %Y"),
        days_in_target_month=monthrange(target_month_start.year, target_month_start.month)[1],
        items=[LeaveRead.model_validate(item) for item in items],
    )


def submit_leave_planning_sheet(db: Session, user: User, payload: LeaveSheetSubmit) -> LeavePlanningSheetRead:
    if user.role != UserRole.EMPLOYEE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only employees can submit the leave sheet")

    current = now_ist()
    if not is_leave_planning_window_open(current):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Next month leave sheet can be submitted only from the 20th to the 24th IST.",
        )

    target_month_start, target_month_end = _get_next_month_bounds(current.date())
    seen_dates: set[date] = set()
    existing_by_date = {
        item.start_date: item
        for item in db.scalars(
            select(LeaveRequest).where(
                LeaveRequest.employee_id == user.id,
                LeaveRequest.planning_month == target_month_start,
            )
        ).all()
    }

    submitted_count = 0
    for day in payload.days:
        if day.date in seen_dates:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Duplicate dates are not allowed in the leave sheet")
        seen_dates.add(day.date)

        if day.date < target_month_start or day.date > target_month_end:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"All selected dates must belong to {target_month_start.strftime('%B %Y')}",
            )

        existing = existing_by_date.get(day.date)
        if existing:
            if existing.status != LeaveStatus.PENDING:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Leave on {day.date} has already been reviewed and cannot be changed from the sheet.",
                )
            existing.leave_type = day.leave_type.value
            existing.reason = day.reason
            db.add(existing)
        else:
            db.add(
                LeaveRequest(
                    employee_id=user.id,
                    start_date=day.date,
                    end_date=day.date,
                    planning_month=target_month_start,
                    leave_type=day.leave_type.value,
                    reason=day.reason,
                )
            )
        submitted_count += 1

    admins = db.scalars(select(User).where(User.role == UserRole.ADMIN, User.is_deleted.is_(False), User.is_active.is_(True))).all()
    for admin in admins:
        create_notification(
            db,
            user_id=admin.id,
            message=(
                f"{user.name} submitted {submitted_count} planned leave day"
                f"{'' if submitted_count == 1 else 's'} for {target_month_start.strftime('%B %Y')}."
            ),
            notification_type=NotificationType.SYSTEM,
        )

    db.commit()
    return get_leave_planning_sheet(db, user)


def list_my_leaves(db: Session, user: User) -> list[LeaveRequest]:
    return db.scalars(
        select(LeaveRequest)
        .where(LeaveRequest.employee_id == user.id)
        .order_by(LeaveRequest.created_at.desc())
    ).all()


def list_all_leaves(db: Session) -> list[SimpleNamespace]:
    rows = db.execute(
        select(LeaveRequest, User.name, User.email)
        .join(User, User.id == LeaveRequest.employee_id)
        .order_by(LeaveRequest.created_at.desc())
    ).all()
    return [
        SimpleNamespace(
            id=leave_request.id,
            employee_id=leave_request.employee_id,
            start_date=leave_request.start_date,
            end_date=leave_request.end_date,
            planning_month=leave_request.planning_month,
            leave_type=leave_request.leave_type,
            reason=leave_request.reason,
            status=leave_request.status,
            reviewed_by=leave_request.reviewed_by,
            reviewed_at=leave_request.reviewed_at,
            review_comment=leave_request.review_comment,
            created_at=leave_request.created_at,
            updated_at=leave_request.updated_at,
            employee_name=employee_name,
            employee_email=employee_email,
        )
        for leave_request, employee_name, employee_email in rows
    ]


def review_leave_request(
    db: Session,
    leave_id: UUID,
    admin_user: User,
    decision: LeaveStatus,
    review_comment: str | None = None,
) -> LeaveRequest:
    leave_request = db.get(LeaveRequest, leave_id)
    if not leave_request:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave request not found")
    if leave_request.status != LeaveStatus.PENDING:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Leave request has already been reviewed")

    leave_request.status = decision
    leave_request.reviewed_by = admin_user.id
    leave_request.reviewed_at = now_ist()
    leave_request.review_comment = review_comment
    db.add(leave_request)

    decision_text = "approved" if decision == LeaveStatus.APPROVED else "rejected"
    create_notification(
        db,
        user_id=leave_request.employee_id,
        message=f"Your leave request from {leave_request.start_date} to {leave_request.end_date} was {decision_text}.",
        notification_type=NotificationType.SYSTEM,
    )

    db.commit()
    db.refresh(leave_request)
    return leave_request
