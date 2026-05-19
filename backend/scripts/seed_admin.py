from app.db.session import create_session_with_retry
from app.services.admin_seed_service import seed_default_admins


def seed_admin() -> None:
    db = create_session_with_retry()
    try:
        admins = seed_default_admins(db)
        print("Seeded admins:")
        for admin in admins:
            print(f"- {admin.email}")
    finally:
        db.close()


if __name__ == "__main__":
    seed_admin()
