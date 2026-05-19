from functools import lru_cache
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class SeedAdminConfig(BaseModel):
    name: str | None = None
    email: str
    password: str


class Settings(BaseSettings):
    app_name: str = "Employee Management Portal API"
    app_env: str = "development"
    app_debug: bool = True
    api_v1_prefix: str = "/api/v1"

    secret_key: str = Field(..., alias="SECRET_KEY")
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7

    database_url: str = Field(..., alias="DATABASE_URL")

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_from_name: str = "Employee Portal"

    default_admins: list[SeedAdminConfig] = Field(default_factory=list, alias="DEFAULT_ADMINS")
    default_admin_name: str = "System Admin"
    default_admin_email: str = "admin@example.com"
    default_admin_password: str = "Admin@123456"

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=False,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
