from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models.user import User
from app.schemas.employee import EmployeeCreate, EmployeeCreateResponse, EmployeeListResponse, EmployeeRead, EmployeeUpdate
from app.services.user_service import create_employee, list_directory, list_employees, soft_delete_employee, update_employee

router = APIRouter(prefix="/employees", tags=["employees"])


@router.get("/directory", response_model=list[EmployeeRead], dependencies=[Depends(get_current_user)])
def list_directory_endpoint(db: Session = Depends(get_db)) -> list[EmployeeRead]:
    items = list_directory(db)
    return [EmployeeRead.model_validate(item) for item in items]


@router.post("", response_model=EmployeeCreateResponse, dependencies=[Depends(require_admin)])
def create_employee_endpoint(
    payload: EmployeeCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> EmployeeCreateResponse:
    employee, generated_password = create_employee(db, payload, background_tasks)
    return EmployeeCreateResponse(employee=EmployeeRead.model_validate(employee), generated_password=generated_password)


@router.get("", response_model=EmployeeListResponse, dependencies=[Depends(require_admin)])
def list_employees_endpoint(
    skip: int = 0,
    limit: int = Query(default=10, le=100),
    search: str | None = None,
    db: Session = Depends(get_db),
) -> EmployeeListResponse:
    items, total = list_employees(db, skip, limit, search)
    return EmployeeListResponse(
        items=[EmployeeRead.model_validate(item) for item in items],
        total=total,
        skip=skip,
        limit=limit,
    )


@router.put("/{employee_id}", response_model=EmployeeRead, dependencies=[Depends(require_admin)])
def update_employee_endpoint(
    employee_id: UUID,
    payload: EmployeeUpdate,
    db: Session = Depends(get_db),
) -> EmployeeRead:
    employee = db.get(User, employee_id)
    if not employee or employee.is_deleted or employee.role.value != "employee":
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")
    employee = update_employee(db, employee, payload)
    return EmployeeRead.model_validate(employee)


@router.delete("/{employee_id}", response_model=EmployeeRead, dependencies=[Depends(require_admin)])
def delete_employee_endpoint(employee_id: UUID, db: Session = Depends(get_db)) -> EmployeeRead:
    employee = db.get(User, employee_id)
    if not employee or employee.is_deleted or employee.role.value != "employee":
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")
    employee = soft_delete_employee(db, employee)
    return EmployeeRead.model_validate(employee)
