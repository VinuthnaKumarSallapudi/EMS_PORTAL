from fastapi import BackgroundTasks, HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.security import create_password_hash
from app.models.team import Team
from app.models.user import User, UserRole
from app.schemas.employee import EmployeeCreate, EmployeeUpdate
from app.services.email_service import send_employee_credentials_email
from app.utils.passwords import generate_secure_password


def create_employee(db: Session, payload: EmployeeCreate, background_tasks: BackgroundTasks) -> tuple[User, str]:
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")

    if payload.role == UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Use seed flow for admin accounts")
    if payload.team_id and not db.get(Team, payload.team_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")

    raw_password = generate_secure_password()
    user = User(
        name=payload.name,
        email=payload.email,
        password_hash=create_password_hash(raw_password),
        role=payload.role,
        team_id=payload.team_id,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    background_tasks.add_task(send_employee_credentials_email, user.email, user.name, raw_password)
    return user, raw_password


def list_employees(db: Session, skip: int, limit: int, search: str | None) -> tuple[list[User], int]:
    filters = [User.is_deleted.is_(False), User.role == UserRole.EMPLOYEE]
    if search:
        pattern = f"%{search}%"
        filters.append(or_(User.name.ilike(pattern), User.email.ilike(pattern)))

    query = select(User).where(*filters).order_by(User.created_at.desc())
    items = db.scalars(query.offset(skip).limit(limit)).all()
    total = db.scalar(select(func.count()).select_from(User).where(*filters)) or 0
    return items, total


def list_directory(db: Session) -> list[User]:
    return db.scalars(
        select(User)
        .where(User.is_deleted.is_(False), User.is_active.is_(True))
        .order_by(User.role.asc(), User.name.asc())
    ).all()


def update_employee(db: Session, user: User, payload: EmployeeUpdate) -> User:
    update_data = payload.model_dump(exclude_unset=True)
    if "email" in update_data:
        existing = db.scalar(select(User).where(User.email == update_data["email"], User.id != user.id))
        if existing:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already in use")
    if update_data.get("role") == UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Promoting users to admin is not allowed here")
    if "team_id" in update_data and update_data["team_id"] and not db.get(Team, update_data["team_id"]):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")

    for field, value in update_data.items():
        setattr(user, field, value)

    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def soft_delete_employee(db: Session, user: User) -> User:
    user.is_deleted = True
    user.is_active = False
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
