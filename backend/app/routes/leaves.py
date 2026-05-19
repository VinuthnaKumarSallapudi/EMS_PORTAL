from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models.leave_request import LeaveStatus
from app.models.user import User
from app.schemas.leave import (
    LeaveAdminListResponse,
    LeaveAdminRead,
    LeaveCreate,
    LeaveDecision,
    LeaveListResponse,
    LeavePlanningSheetRead,
    LeaveRead,
    LeaveSheetSubmit,
)
from app.services.leave_service import (
    create_leave_request,
    get_leave_planning_sheet,
    list_all_leaves,
    list_my_leaves,
    review_leave_request,
    submit_leave_planning_sheet,
)

router = APIRouter(prefix="/leaves", tags=["leaves"])


@router.post("", response_model=LeaveRead)
def create_leave_endpoint(
    payload: LeaveCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeaveRead:
    leave_request = create_leave_request(db, current_user, payload)
    return LeaveRead.model_validate(leave_request)


@router.get("/me", response_model=LeaveListResponse)
def list_my_leaves_endpoint(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeaveListResponse:
    items = list_my_leaves(db, current_user)
    return LeaveListResponse(items=[LeaveRead.model_validate(item) for item in items])


@router.get("/planning-sheet", response_model=LeavePlanningSheetRead)
def get_planning_sheet_endpoint(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeavePlanningSheetRead:
    return get_leave_planning_sheet(db, current_user)


@router.post("/planning-sheet", response_model=LeavePlanningSheetRead)
def submit_planning_sheet_endpoint(
    payload: LeaveSheetSubmit,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeavePlanningSheetRead:
    return submit_leave_planning_sheet(db, current_user, payload)


@router.get("", response_model=LeaveAdminListResponse, dependencies=[Depends(require_admin)])
def list_leaves_endpoint(db: Session = Depends(get_db)) -> LeaveAdminListResponse:
    items = list_all_leaves(db)
    return LeaveAdminListResponse(items=[LeaveAdminRead.model_validate(item) for item in items])


@router.post("/{leave_id}/approve", response_model=LeaveRead, dependencies=[Depends(require_admin)])
def approve_leave_endpoint(
    leave_id: UUID,
    payload: LeaveDecision,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeaveRead:
    leave_request = review_leave_request(db, leave_id, current_user, LeaveStatus.APPROVED, payload.review_comment)
    return LeaveRead.model_validate(leave_request)


@router.post("/{leave_id}/reject", response_model=LeaveRead, dependencies=[Depends(require_admin)])
def reject_leave_endpoint(
    leave_id: UUID,
    payload: LeaveDecision,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeaveRead:
    leave_request = review_leave_request(db, leave_id, current_user, LeaveStatus.REJECTED, payload.review_comment)
    return LeaveRead.model_validate(leave_request)
