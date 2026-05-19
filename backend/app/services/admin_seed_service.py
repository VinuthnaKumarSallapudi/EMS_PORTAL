import logging

from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.core.config import SeedAdminConfig, settings
from app.core.security import create_password_hash
from app.db.session import create_session_with_retry
from app.models.user import User, UserRole

logger = logging.getLogger(__name__)


def _derive_admin_name(config: SeedAdminConfig) -> str:
    if config.name and config.name.strip():
        return config.name.strip()

    local_part = config.email.split("@", 1)[0].replace(".", " ").replace("_", " ").replace("-", " ").strip()
    if not local_part:
        return "System Admin"
    return " ".join(part.capitalize() for part in local_part.split())


def get_seed_admins() -> list[SeedAdminConfig]:
    if settings.default_admins:
        return settings.default_admins

    return [
        SeedAdminConfig(
            name=settings.default_admin_name,
            email=settings.default_admin_email,
            password=settings.default_admin_password,
        )
    ]


def seed_default_admins(db: Session) -> list[User]:
    seeded_users: list[User] = []

    for config in get_seed_admins():
        existing = db.scalar(select(User).where(User.email == config.email))
        if existing:
            existing.name = _derive_admin_name(config)
            existing.password_hash = create_password_hash(config.password)
            existing.role = UserRole.ADMIN
            existing.is_active = True
            existing.is_deleted = False
            db.add(existing)
            seeded_users.append(existing)
            continue

        admin = User(
            name=_derive_admin_name(config),
            email=config.email,
            password_hash=create_password_hash(config.password),
            role=UserRole.ADMIN,
            is_active=True,
        )
        db.add(admin)
        seeded_users.append(admin)

    db.commit()
    for user in seeded_users:
        db.refresh(user)
    return seeded_users


def ensure_default_admins() -> bool:
    try:
        db = create_session_with_retry()
    except OperationalError as exc:
        logger.warning("Skipping default admin seed due to database connection issue: %s", exc)
        return False

    try:
        seed_default_admins(db)
        logger.info("Default admin accounts ensured")
        return True
    finally:
        db.close()
