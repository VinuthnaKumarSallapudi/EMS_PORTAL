from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.models.message import Message
from app.models.notification import NotificationType
from app.models.project import Project
from app.models.project_member import ProjectMember
from app.models.user import User, UserRole
from app.schemas.message import MessageCreate
from app.services.notification_service import create_notification


def _get_project_chat(db: Session, current_user: User, project_id: UUID) -> Project:
    project = db.get(Project, project_id)
    if not project or project.is_deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    if current_user.role == UserRole.ADMIN:
        return project

    is_member = db.scalar(
        select(func.count())
        .select_from(ProjectMember)
        .where(ProjectMember.project_id == project_id, ProjectMember.user_id == current_user.id)
    )
    if not is_member:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not assigned to this project")
    return project


def create_message(db: Session, sender: User, payload: MessageCreate) -> Message:
    if bool(payload.receiver_id) == bool(payload.project_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either receiver_id or project_id",
        )

    if payload.receiver_id:
        receiver = db.get(User, payload.receiver_id)
        if not receiver or receiver.is_deleted or not receiver.is_active:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Receiver not found")

    project = None
    if payload.project_id:
        project = _get_project_chat(db, sender, payload.project_id)

    message = Message(
        sender_id=sender.id,
        receiver_id=payload.receiver_id,
        project_id=payload.project_id,
        message=payload.message,
    )
    db.add(message)
    db.flush()

    if payload.receiver_id:
        create_notification(
            db,
            user_id=payload.receiver_id,
            message=f"New message from {sender.name}.",
            notification_type=NotificationType.MESSAGE,
            related_message_id=message.id,
        )
    else:
        recipients = db.scalars(
            select(User)
            .join(ProjectMember, ProjectMember.user_id == User.id)
            .where(
                ProjectMember.project_id == payload.project_id,
                User.id != sender.id,
                User.is_deleted.is_(False),
                User.is_active.is_(True),
            )
        ).all()
        for recipient in recipients:
            create_notification(
                db,
                user_id=recipient.id,
                message=f"New project message in {project.name if project else 'your project'}.",
                notification_type=NotificationType.MESSAGE,
                related_message_id=message.id,
            )

    db.commit()
    db.refresh(message)
    return message


def get_message_history(
    db: Session,
    current_user: User,
    skip: int,
    limit: int,
    other_user_id: UUID | None = None,
    project_id: UUID | None = None,
) -> tuple[list[Message], int]:
    if other_user_id and project_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Use one history filter at a time")

    if other_user_id:
        other_user = db.get(User, other_user_id)
        if not other_user or other_user.is_deleted or not other_user.is_active:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Receiver not found")
        filters = or_(
            and_(Message.sender_id == current_user.id, Message.receiver_id == other_user_id),
            and_(Message.sender_id == other_user_id, Message.receiver_id == current_user.id),
        )
        query = select(Message).where(filters).order_by(Message.created_at.desc())
        items = db.scalars(query.offset(skip).limit(limit)).all()
        total = db.scalar(select(func.count()).select_from(Message).where(filters)) or 0
        return items, total

    if project_id:
        _get_project_chat(db, current_user, project_id)
        query = select(Message).where(Message.project_id == project_id).order_by(Message.created_at.desc())
        items = db.scalars(query.offset(skip).limit(limit)).all()
        total = db.scalar(select(func.count()).select_from(Message).where(Message.project_id == project_id)) or 0
        return items, total

    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide other_user_id or project_id")
