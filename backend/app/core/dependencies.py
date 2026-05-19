from typing import Generator
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.core.security import decode_token
from app.db.session import engine, get_db, is_retryable_db_error
from app.models.user import User, UserRole

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


def _load_current_user(db: Session, user_id: UUID) -> User | None:
    for attempt in range(2):
        try:
            return db.get(User, user_id)
        except OperationalError as exc:
            if attempt == 0 and is_retryable_db_error(exc):
                engine.dispose()
                db.rollback()
                continue
            raise


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        payload = decode_token(token)
        if payload.get("type") != "access":
            raise credentials_exception
        user_id = payload.get("sub")
        if user_id is None:
            raise credentials_exception
        user = _load_current_user(db, UUID(user_id))
    except (ValueError, TypeError):
        raise credentials_exception

    if not user or user.is_deleted or not user.is_active:
        raise credentials_exception
    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return current_user


def get_pagination(skip: int = 0, limit: int = 10) -> tuple[int, int]:
    return skip, min(limit, 100)
