# Employee Management Portal Backend

FastAPI backend for an employee management portal with PostgreSQL, JWT auth, RBAC, attendance, projects, teams, notifications, announcements, and WebSocket chat.

## Quick Start

1. Use the existing `.env` in `backend/`.
2. Start the API:

```bash
docker-compose up --build
```

3. Run migrations:

```bash
alembic upgrade head
```

4. Seed the default admin:

```bash
python scripts/seed_admin.py
```

## Main Features

- JWT access and refresh authentication
- Admin-only employee management
- Team and project management
- Attendance check-in/check-out tracking
- Announcements and notifications
- One-to-one and team chat over WebSockets
