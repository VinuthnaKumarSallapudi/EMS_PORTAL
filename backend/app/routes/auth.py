from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.schemas.auth import (
    ChangePasswordRequest,
    CurrentUserResponse,
    ForgotPasswordRequest,
    LoginRequest,
    PasswordChangeResponse,
    RefreshRequest,
    TokenResponse,
)
from app.services.auth_service import authenticate_user, change_password, forgot_password, issue_tokens, refresh_access_token

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = authenticate_user(db, payload.email, payload.password)
    tokens = issue_tokens(db, user)
    return TokenResponse(**tokens)


@router.post("/refresh", response_model=TokenResponse)
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)) -> TokenResponse:
    tokens = refresh_access_token(db, payload.refresh_token)
    return TokenResponse(**tokens)


@router.post("/forgot-password", response_model=PasswordChangeResponse)
def forgot_password_endpoint(payload: ForgotPasswordRequest, db: Session = Depends(get_db)) -> PasswordChangeResponse:
    forgot_password(db, payload.email)
    return PasswordChangeResponse(detail="If an active account exists for that email, a new password has been sent.")


@router.get("/me", response_model=CurrentUserResponse)
def me(current_user=Depends(get_current_user)) -> CurrentUserResponse:
    return CurrentUserResponse(
        id=current_user.id,
        name=current_user.name,
        email=current_user.email,
        role=current_user.role.value,
        team_id=current_user.team_id,
    )


@router.post("/change-password", response_model=PasswordChangeResponse)
def change_password_endpoint(
    payload: ChangePasswordRequest,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PasswordChangeResponse:
    change_password(db, current_user, payload.new_password, payload.confirm_password)
    return PasswordChangeResponse(detail="Password updated successfully")
