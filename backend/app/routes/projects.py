from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models.project import Project
from app.models.user import User
from app.schemas.project import ProjectCreate, ProjectListResponse, ProjectRead, ProjectUpdate
from app.services.project_service import create_project, list_projects, update_project

router = APIRouter(prefix="/projects", tags=["projects"], dependencies=[Depends(get_current_user)])


@router.post("", response_model=ProjectRead, dependencies=[Depends(require_admin)])
def create_project_endpoint(
    payload: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectRead:
    project = create_project(db, payload, current_user)
    return ProjectRead.model_validate(project)


@router.get("", response_model=ProjectListResponse)
def list_projects_endpoint(
    skip: int = 0,
    limit: int = Query(default=10, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProjectListResponse:
    items, total = list_projects(db, current_user, skip, limit)
    return ProjectListResponse(
        items=[ProjectRead.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.put("/{project_id}", response_model=ProjectRead, dependencies=[Depends(require_admin)])
def update_project_endpoint(
    project_id: UUID,
    payload: ProjectUpdate,
    db: Session = Depends(get_db),
) -> ProjectRead:
    project = db.get(Project, project_id)
    if not project or project.is_deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    project = update_project(db, project, payload)
    return ProjectRead.model_validate(project)
