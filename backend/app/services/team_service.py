from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.notification import NotificationType
from app.models.project import Project
from app.models.team import Team
from app.models.user import User, UserRole
from app.schemas.team import TeamCreate
from app.services.notification_service import create_notification
from app.services.project_service import sync_project_members_for_team


def create_team(db: Session, payload: TeamCreate) -> Team:
    existing = db.scalar(select(Team).where(Team.name == payload.name, Team.is_deleted.is_(False)))
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Team already exists")

    team = Team(name=payload.name)
    db.add(team)
    db.commit()
    db.refresh(team)
    return team


def list_teams(db: Session, skip: int, limit: int) -> tuple[list[Team], int]:
    query = select(Team).where(Team.is_deleted.is_(False)).order_by(Team.created_at.desc())
    items = db.scalars(query.offset(skip).limit(limit)).all()
    total = db.scalar(select(func.count()).select_from(Team).where(Team.is_deleted.is_(False))) or 0
    return items, total


def assign_employees_to_team(db: Session, team: Team, employee_ids: list) -> Team:
    requested_ids = set(employee_ids)
    employees = db.scalars(select(User).where(User.id.in_(employee_ids), User.is_deleted.is_(False))).all()
    if len(employees) != len(requested_ids):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or more employees not found")

    current_members = db.scalars(
        select(User).where(User.team_id == team.id, User.is_deleted.is_(False), User.role == UserRole.EMPLOYEE)
    ).all()
    current_member_ids = {employee.id for employee in current_members}
    removed_members = [employee for employee in current_members if employee.id not in requested_ids]

    previous_team_ids = {employee.id: employee.team_id for employee in employees}
    for employee in employees:
        if employee.role != UserRole.EMPLOYEE:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only employees can be assigned to teams")
        employee.team_id = team.id
        db.add(employee)

    for employee in removed_members:
        employee.team_id = None
        db.add(employee)
        create_notification(
            db,
            user_id=employee.id,
            message=f"You have been removed from team '{team.name}'.",
            notification_type=NotificationType.SYSTEM,
        )

    for employee in employees:
        if previous_team_ids.get(employee.id) != team.id:
            create_notification(
                db,
                user_id=employee.id,
                message=f"You have been added to team '{team.name}'.",
                notification_type=NotificationType.SYSTEM,
            )

    old_team_ids = {team_id for team_id in previous_team_ids.values() if team_id and team_id != team.id}
    sync_project_members_for_team(db, team.id)
    for old_team_id in old_team_ids:
        sync_project_members_for_team(db, old_team_id)

    project_names = db.scalars(select(Project.name).where(Project.team_id == team.id, Project.is_deleted.is_(False))).all()
    for employee in employees:
        if employee.id not in current_member_ids:
            for project_name in project_names:
                create_notification(
                    db,
                    user_id=employee.id,
                    message=f"You have access to project '{project_name}' through team '{team.name}'.",
                    notification_type=NotificationType.PROJECT_ASSIGNMENT,
                )

    db.commit()
    db.refresh(team)
    return team
