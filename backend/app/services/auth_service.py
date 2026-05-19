import hashlib
from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    create_access_token,
    create_password_hash,
    create_refresh_token,
    decode_token,
    verify_password,
)
from app.core.timezone import now_ist
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.services.email_service import send_password_reset_email
from app.utils.passwords import generate_secure_password


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def authenticate_user(db: Session, email: str, password: str) -> User:
    user = db.scalar(select(User).where(User.email == email, User.is_deleted.is_(False)))
    if not user or not verify_password(password, user.password_hash) or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    return user


def change_password(db: Session, user: User, new_password: str, confirm_password: str) -> None:
    if new_password != confirm_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Passwords do not match")
    if verify_password(new_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from the current password",
        )

    user.password_hash = create_password_hash(new_password)
    db.add(user)
    db.commit()


def forgot_password(db: Session, email: str) -> None:
    user = db.scalar(select(User).where(User.email == email, User.is_deleted.is_(False), User.is_active.is_(True)))
    if not user:
        return

    raw_password = generate_secure_password()
    user.password_hash = create_password_hash(raw_password)
    db.add(user)

    refresh_tokens = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == user.id,
            RefreshToken.revoked_at.is_(None),
        )
    ).all()
    for token in refresh_tokens:
        token.revoked_at = now_ist()
        db.add(token)

    db.commit()
    send_password_reset_email(user.email, user.name, raw_password)


def issue_tokens(db: Session, user: User) -> dict[str, str]:
    access_token = create_access_token(str(user.id))
    refresh_token = create_refresh_token(str(user.id))

    token_record = RefreshToken(
        user_id=user.id,
        token_hash=_hash_token(refresh_token),
        expires_at=now_ist() + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(token_record)
    db.commit()
    return {"access_token": access_token, "refresh_token": refresh_token}


def refresh_access_token(db: Session, refresh_token: str) -> dict[str, str]:
    try:
        payload = decode_token(refresh_token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token") from exc

    if payload.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    token_hash = _hash_token(refresh_token)
    token_record = db.scalar(
        select(RefreshToken).where(
            RefreshToken.token_hash == token_hash,
            RefreshToken.revoked_at.is_(None),
        )
    )

    if not token_record or token_record.expires_at < now_ist():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token expired or revoked")

    user = db.get(User, token_record.user_id)
    if not user or user.is_deleted or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User is inactive")

    token_record.revoked_at = now_ist()
    db.add(token_record)
    db.flush()

    access_token = create_access_token(str(user.id))
    new_refresh_token = create_refresh_token(str(user.id))
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=_hash_token(new_refresh_token),
            expires_at=now_ist() + timedelta(days=settings.refresh_token_expire_days),
        )
    )
    db.commit()
    return {"access_token": access_token, "refresh_token": new_refresh_token}
