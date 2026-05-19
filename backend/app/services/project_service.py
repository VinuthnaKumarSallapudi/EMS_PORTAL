from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.notification import NotificationType
from app.models.project import Project
from app.models.project_member import ProjectMember
from app.models.team import Team
from app.models.user import User, UserRole
from app.schemas.project import ProjectCreate, ProjectUpdate
from app.services.notification_service import create_notification


def get_team_members(db: Session, team_id) -> list[User]:
    if not team_id:
        return []
    return db.scalars(
        select(User).where(
            User.team_id == team_id,
            User.role == UserRole.EMPLOYEE,
            User.is_deleted.is_(False),
            User.is_active.is_(True),
        )
    ).all()


def _replace_project_members(db: Session, project: Project, members: list[User]) -> None:
    project.project_members.clear()
    for member in members:
        project.project_members.append(ProjectMember(user_id=member.id))


def create_project(db: Session, payload: ProjectCreate, created_by: User) -> Project:
    if payload.team_id and not db.get(Team, payload.team_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")
    members = get_team_members(db, payload.team_id)

    project = Project(
        name=payload.name,
        description=payload.description,
        team_id=payload.team_id,
        progress=payload.progress,
        status=payload.status,
        created_by=created_by.id,
    )
    db.add(project)
    db.flush()
    _replace_project_members(db, project, members)

    for member in members:
        create_notification(
            db,
            user_id=member.id,
            message=f"You have been assigned to project '{project.name}'.",
            notification_type=NotificationType.PROJECT_ASSIGNMENT,
            related_project_id=project.id,
        )

    db.commit()
    db.refresh(project)
    return db.scalar(
        select(Project)
        .options(selectinload(Project.project_members).selectinload(ProjectMember.user))
        .where(Project.id == project.id)
    ) or project


def list_projects(db: Session, user: User, skip: int, limit: int) -> tuple[list[Project], int]:
    query = (
        select(Project)
        .options(selectinload(Project.project_members).selectinload(ProjectMember.user))
        .where(Project.is_deleted.is_(False))
        .order_by(Project.created_at.desc())
    )

    if user.role != UserRole.ADMIN:
        query = query.join(ProjectMember, ProjectMember.project_id == Project.id).where(ProjectMember.user_id == user.id)
        total = db.scalar(
            select(func.count())
            .select_from(Project)
            .join(ProjectMember, ProjectMember.project_id == Project.id)
            .where(Project.is_deleted.is_(False), ProjectMember.user_id == user.id)
        ) or 0
    else:
        total = db.scalar(select(func.count()).select_from(Project).where(Project.is_deleted.is_(False))) or 0

    items = db.scalars(query.offset(skip).limit(limit)).unique().all()
    return items, total


def update_project(db: Session, project: Project, payload: ProjectUpdate) -> Project:
    update_data = payload.model_dump(exclude_unset=True)
    next_team_id = update_data.get("team_id", project.team_id)

    if next_team_id and not db.get(Team, next_team_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")

    previous_member_ids = {membership.user_id for membership in project.project_members}
    update_data.pop("member_ids", None)
    members = get_team_members(db, next_team_id)

    for field, value in update_data.items():
        setattr(project, field, value)

    _replace_project_members(db, project, members)
    for member in members:
        if member.id not in previous_member_ids:
            create_notification(
                db,
                user_id=member.id,
                message=f"You have been assigned to project '{project.name}'.",
                notification_type=NotificationType.PROJECT_ASSIGNMENT,
                related_project_id=project.id,
            )

    db.add(project)
    db.commit()
    db.refresh(project)
    return db.scalar(
        select(Project)
        .options(selectinload(Project.project_members).selectinload(ProjectMember.user))
        .where(Project.id == project.id)
    ) or project


def get_project_member_ids(db: Session, project_id) -> list:
    return db.scalars(select(ProjectMember.user_id).where(ProjectMember.project_id == project_id)).all()


def get_project(db: Session, project_id) -> Project | None:
    return db.scalar(
        select(Project)
        .options(selectinload(Project.project_members).selectinload(ProjectMember.user))
        .where(Project.id == project_id, Project.is_deleted.is_(False))
    )


def sync_project_members_for_team(db: Session, team_id) -> None:
    if not team_id:
        return
    members = get_team_members(db, team_id)
    projects = db.scalars(
        select(Project)
        .options(selectinload(Project.project_members))
        .where(Project.team_id == team_id, Project.is_deleted.is_(False))
    ).all()
    for project in projects:
        _replace_project_members(db, project, members)
        db.add(project)
