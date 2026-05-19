from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.message import MessageCreate, MessageListResponse, MessageRead
from app.services.message_service import create_message, get_message_history

router = APIRouter(prefix="/messages", tags=["messages"])


@router.post("", response_model=MessageRead)
def create_message_endpoint(
    payload: MessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MessageRead:
    message = create_message(db, current_user, payload)
    return MessageRead.model_validate(message)


@router.get("", response_model=MessageListResponse)
def get_messages_endpoint(
    other_user_id: UUID | None = None,
    project_id: UUID | None = None,
    skip: int = 0,
    limit: int = Query(default=20, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> MessageListResponse:
    items, total = get_message_history(db, current_user, skip, limit, other_user_id, project_id)
    return MessageListResponse(items=[MessageRead.model_validate(item) for item in items], total=total, skip=skip, limit=limit)
