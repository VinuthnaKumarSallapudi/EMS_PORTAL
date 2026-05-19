from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.models.notification import Notification
from app.models.user import User
from app.schemas.notification import NotificationListResponse, NotificationRead
from app.services.leave_service import ensure_next_month_leave_sheet_notifications
from app.services.notification_service import list_notifications, mark_all_notifications_read, mark_notification_read

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=NotificationListResponse)
def list_notifications_endpoint(
    skip: int = 0,
    limit: int = Query(default=20, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> NotificationListResponse:
    ensure_next_month_leave_sheet_notifications(db)
    items, total = list_notifications(db, current_user.id, skip, limit)
    return NotificationListResponse(
        items=[NotificationRead.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.post("/{notification_id}/read", response_model=NotificationRead)
def mark_read_endpoint(
    notification_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> NotificationRead:
    notification = db.get(Notification, notification_id)
    if not notification or notification.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    notification = mark_notification_read(db, notification)
    db.commit()
    db.refresh(notification)
    return NotificationRead.model_validate(notification)


@router.post("/read-all")
def mark_all_read_endpoint(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, int]:
    updated = mark_all_notifications_read(db, current_user.id)
    db.commit()
    return {"updated": updated}
