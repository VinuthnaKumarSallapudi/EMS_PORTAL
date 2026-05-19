from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models.user import User
from app.schemas.announcement import AnnouncementCreate, AnnouncementListResponse, AnnouncementRead
from app.services.announcement_service import create_announcement, list_announcements

router = APIRouter(prefix="/announcements", tags=["announcements"], dependencies=[Depends(get_current_user)])


@router.post("", response_model=AnnouncementRead, dependencies=[Depends(require_admin)])
def create_announcement_endpoint(
    payload: AnnouncementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AnnouncementRead:
    announcement = create_announcement(db, payload, current_user)
    return AnnouncementRead.model_validate(announcement)


@router.get("", response_model=AnnouncementListResponse)
def list_announcements_endpoint(
    skip: int = 0,
    limit: int = Query(default=20, le=100),
    db: Session = Depends(get_db),
) -> AnnouncementListResponse:
    items, total = list_announcements(db, skip, limit)
    return AnnouncementListResponse(
        items=[AnnouncementRead.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )
