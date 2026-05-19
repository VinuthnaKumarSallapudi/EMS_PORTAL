import logging

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError

from app.core.config import settings
from app.db.session import ensure_database_bootstrapped, engine
from app.routes import announcements, attendance, auth, employees, leaves, messages, notifications, projects, teams
from app.services.admin_seed_service import ensure_default_admins
from app.websocket.chat import router as websocket_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

app = FastAPI(title=settings.app_name, debug=settings.app_debug)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def is_transient_db_disconnect(exc: OperationalError) -> bool:
    message = str(exc).lower()
    return (
        exc.connection_invalidated
        or "server closed the connection unexpectedly" in message
        or "terminating connection" in message
        or "connection not open" in message
        or "timeout expired" in message
        or "connection timed out" in message
        or "connection refused" in message
        or "ssl connection has been closed unexpectedly" in message
    )


@app.middleware("http")
async def retry_transient_db_read_errors(request: Request, call_next):
    safe_methods = {"GET", "HEAD", "OPTIONS"}
    attempts = 2 if request.method in safe_methods else 1

    for attempt in range(attempts):
        try:
            return await call_next(request)
        except OperationalError as exc:
            if attempt == 0 and is_transient_db_disconnect(exc):
                logging.warning("Retrying %s %s after transient database disconnect", request.method, request.url.path)
                continue
            raise


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": exc.errors()},
    )


@app.exception_handler(OperationalError)
async def operational_error_handler(_: Request, exc: OperationalError) -> JSONResponse:
    logging.exception("Database operational error", exc_info=exc)
    engine.dispose()
    detail = "Database connection was interrupted. Please retry."
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": detail},
    )


@app.exception_handler(Exception)
async def global_exception_handler(_: Request, exc: Exception) -> JSONResponse:
    logging.exception("Unhandled exception", exc_info=exc)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error"},
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.on_event("startup")
def startup_event() -> None:
    if not ensure_database_bootstrapped():
        logging.warning("Application started without database bootstrap. The API will recover automatically when the database is reachable again.")
        return

    if not ensure_default_admins():
        logging.warning("Application started without ensuring default admins. They will be created automatically once the database is reachable again.")


app.include_router(auth.router, prefix=settings.api_v1_prefix)
app.include_router(employees.router, prefix=settings.api_v1_prefix)
app.include_router(teams.router, prefix=settings.api_v1_prefix)
app.include_router(projects.router, prefix=settings.api_v1_prefix)
app.include_router(attendance.router, prefix=settings.api_v1_prefix)
app.include_router(leaves.router, prefix=settings.api_v1_prefix)
app.include_router(messages.router, prefix=settings.api_v1_prefix)
app.include_router(announcements.router, prefix=settings.api_v1_prefix)
app.include_router(notifications.router, prefix=settings.api_v1_prefix)
app.include_router(websocket_router)
