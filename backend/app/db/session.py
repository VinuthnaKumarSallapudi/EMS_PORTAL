import logging
import time
from threading import Lock
from typing import Generator

from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.db.bootstrap import Base

logger = logging.getLogger(__name__)
_bootstrap_lock = Lock()
_bootstrap_completed = False
_bootstrap_last_failure_at = 0.0
_bootstrap_retry_cooldown_seconds = 30.0
_db_retry_attempts = 2
_db_retry_delay_seconds = 1.0

engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_recycle=180,
    pool_timeout=15,
    pool_use_lifo=True,
    pool_size=3,
    max_overflow=3,
    connect_args={
        "connect_timeout": 10,
        "application_name": "employee_management_portal",
        "keepalives": 1,
        "keepalives_idle": 30,
        "keepalives_interval": 10,
        "keepalives_count": 5,
    },
    future=True,
)


@event.listens_for(engine, "connect")
def set_postgres_timezone(dbapi_connection, _connection_record) -> None:
    cursor = dbapi_connection.cursor()
    try:
        cursor.execute("SET TIME ZONE 'Asia/Kolkata'")
    finally:
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, class_=Session)


def is_retryable_db_error(exc: OperationalError) -> bool:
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


def _retry_pause(attempt: int) -> None:
    time.sleep(_db_retry_delay_seconds * attempt)


def create_session_with_retry() -> Session:
    last_error: OperationalError | None = None

    for attempt in range(1, _db_retry_attempts + 1):
        db = SessionLocal()
        try:
            db.execute(text("SELECT 1"))
            return db
        except OperationalError as exc:
            db.close()
            engine.dispose()
            last_error = exc
            if attempt >= _db_retry_attempts or not is_retryable_db_error(exc):
                raise
            logger.warning(
                "Retrying database session creation (%s/%s) after transient connection error",
                attempt,
                _db_retry_attempts,
            )
            _retry_pause(attempt)

    if last_error is not None:
        raise last_error
    raise RuntimeError("Database session creation failed unexpectedly")


def bootstrap_database() -> None:
    for attempt in range(1, _db_retry_attempts + 1):
        try:
            with engine.begin() as connection:
                connection.execute(text("SET TIME ZONE 'Asia/Kolkata'"))
                Base.metadata.create_all(bind=connection)
                connection.execute(text("ALTER TABLE attendance ADD COLUMN IF NOT EXISTS work_summary TEXT"))
                connection.execute(text("ALTER TABLE attendance ADD COLUMN IF NOT EXISTS completed BOOLEAN"))
                connection.execute(text("ALTER TABLE attendance ADD COLUMN IF NOT EXISTS incomplete_reason TEXT"))
                connection.execute(text("ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS leave_type VARCHAR(50)"))
                connection.execute(text("ALTER TABLE leave_requests ADD COLUMN IF NOT EXISTS planning_month DATE"))
                connection.execute(text("UPDATE leave_requests SET leave_type = 'personal' WHERE leave_type IS NULL"))
                connection.execute(text("ALTER TABLE leave_requests ALTER COLUMN leave_type SET DEFAULT 'personal'"))
                connection.execute(text("ALTER TABLE leave_requests ALTER COLUMN leave_type SET NOT NULL"))
                connection.execute(text("CREATE INDEX IF NOT EXISTS idx_leave_requests_planning_month ON leave_requests(planning_month)"))
                connection.execute(text("ALTER TABLE messages ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES projects(id) ON DELETE CASCADE"))
                connection.execute(text("CREATE INDEX IF NOT EXISTS idx_messages_project_id ON messages(project_id)"))
                connection.execute(text("CREATE INDEX IF NOT EXISTS idx_project_members_user_id ON project_members(user_id)"))
                connection.execute(text("ALTER TABLE messages DROP CONSTRAINT IF EXISTS message_target_check"))
                connection.execute(text("ALTER TABLE messages DROP CONSTRAINT IF EXISTS message_target_check_v2"))
                connection.execute(
                    text(
                        """
                        ALTER TABLE messages
                        ADD CONSTRAINT message_target_check_v2
                        CHECK (((receiver_id IS NOT NULL)::int + (team_id IS NOT NULL)::int + (project_id IS NOT NULL)::int) = 1)
                        """
                    )
                )
            return
        except OperationalError as exc:
            engine.dispose()
            if attempt >= _db_retry_attempts or not is_retryable_db_error(exc):
                raise
            logger.warning(
                "Retrying database bootstrap (%s/%s) after transient connection error",
                attempt,
                _db_retry_attempts,
            )
            _retry_pause(attempt)


def ensure_database_bootstrapped() -> bool:
    global _bootstrap_completed, _bootstrap_last_failure_at

    if _bootstrap_completed:
        return True

    now = time.monotonic()
    if _bootstrap_last_failure_at and (now - _bootstrap_last_failure_at) < _bootstrap_retry_cooldown_seconds:
        return False

    with _bootstrap_lock:
        if _bootstrap_completed:
            return True

        now = time.monotonic()
        if _bootstrap_last_failure_at and (now - _bootstrap_last_failure_at) < _bootstrap_retry_cooldown_seconds:
            return False

        try:
            bootstrap_database()
            _bootstrap_completed = True
            _bootstrap_last_failure_at = 0.0
            logger.info("Database bootstrap completed")
            return True
        except OperationalError as exc:
            _bootstrap_last_failure_at = time.monotonic()
            engine.dispose()
            logger.warning("Database bootstrap skipped due to connection issue: %s", exc)
            return False


def get_db() -> Generator[Session, None, None]:
    ensure_database_bootstrapped()
    db = create_session_with_retry()
    try:
        yield db
    finally:
        db.close()
