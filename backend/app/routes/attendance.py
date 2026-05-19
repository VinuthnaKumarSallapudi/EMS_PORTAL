from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models.user import User
from app.schemas.attendance import (
    AttendanceAdminListResponse,
    AttendanceAdminRead,
    AttendanceCheckInRequest,
    AttendanceCheckOutRequest,
    AttendanceListResponse,
    AttendanceRead,
)
from app.services.attendance_service import check_in, check_out, get_all_attendance, get_my_attendance

router = APIRouter(prefix="/attendance", tags=["attendance"])


@router.post("/check-in", response_model=AttendanceRead)
def check_in_endpoint(
    payload: AttendanceCheckInRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AttendanceRead:
    record = check_in(db, current_user, payload.work_summary)
    return AttendanceRead.model_validate(record)


@router.post("/check-out", response_model=AttendanceRead)
def check_out_endpoint(
    payload: AttendanceCheckOutRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AttendanceRead:
    record = check_out(db, current_user, payload.completed, payload.incomplete_reason)
    return AttendanceRead.model_validate(record)


@router.get("/me", response_model=AttendanceListResponse)
def my_attendance_endpoint(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AttendanceListResponse:
    items = get_my_attendance(db, current_user)
    return AttendanceListResponse(items=[AttendanceRead.model_validate(item) for item in items])


@router.get("/admin", response_model=AttendanceAdminListResponse, dependencies=[Depends(require_admin)])
def admin_attendance_endpoint(db: Session = Depends(get_db)) -> AttendanceAdminListResponse:
    items = get_all_attendance(db)
    return AttendanceAdminListResponse(items=[AttendanceAdminRead.model_validate(item) for item in items])
