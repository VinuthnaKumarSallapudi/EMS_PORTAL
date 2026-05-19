from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models.team import Team
from app.schemas.team import AssignEmployeesRequest, TeamCreate, TeamListResponse, TeamRead
from app.services.team_service import assign_employees_to_team, create_team, list_teams

router = APIRouter(prefix="/teams", tags=["teams"], dependencies=[Depends(get_current_user)])


@router.post("", response_model=TeamRead, dependencies=[Depends(require_admin)])
def create_team_endpoint(payload: TeamCreate, db: Session = Depends(get_db)) -> TeamRead:
    team = create_team(db, payload)
    return TeamRead.model_validate(team)


@router.get("", response_model=TeamListResponse)
def list_teams_endpoint(
    skip: int = 0,
    limit: int = Query(default=10, le=100),
    db: Session = Depends(get_db),
) -> TeamListResponse:
    items, total = list_teams(db, skip, limit)
    return TeamListResponse(items=[TeamRead.model_validate(item) for item in items], total=total, skip=skip, limit=limit)


@router.post("/{team_id}/assign-employees", response_model=TeamRead, dependencies=[Depends(require_admin)])
def assign_employees_endpoint(
    team_id: UUID,
    payload: AssignEmployeesRequest,
    db: Session = Depends(get_db),
) -> TeamRead:
    team = db.get(Team, team_id)
    if not team or team.is_deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")
    team = assign_employees_to_team(db, team, payload.employee_ids)
    return TeamRead.model_validate(team)
