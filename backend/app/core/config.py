from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL


class Settings(BaseSettings):
    model_config = SettingsConfigDict(case_sensitive=False, extra="ignore")

    postgres_user: str
    postgres_password: SecretStr
    postgres_db: str
    postgres_host: str = "db"
    postgres_port: int = Field(default=5432, ge=1, le=65535)
    health_db_timeout_seconds: float = Field(default=3.0, gt=0)

    # Developer-only security settings (README §7, D52, D54). Never exposed in the Admin UI.
    jwt_secret: SecretStr = Field(default=SecretStr(""))
    access_token_minutes: int = Field(default=15, gt=0)
    refresh_token_days: int = Field(default=7, gt=0)
    max_sessions_per_user: int = Field(default=3, gt=0)
    password_min_length: int = Field(default=8, ge=8)
    lockout_threshold: int = Field(default=5, gt=0)
    lockout_minutes: int = Field(default=15, gt=0)
    # Keep true everywhere except plain-HTTP development from another device on the LAN.
    cookie_secure: bool = True
    # Product images. A persistent volume in Compose; included in backups.
    media_dir: str = "/data/media"

    @property
    def database_url(self) -> URL:
        return URL.create(
            "postgresql+asyncpg",
            username=self.postgres_user,
            password=self.postgres_password.get_secret_value(),
            host=self.postgres_host,
            port=self.postgres_port,
            database=self.postgres_db,
        )

    @property
    def jwt_key(self) -> str:
        key = self.jwt_secret.get_secret_value()
        if len(key) < 32:
            raise RuntimeError("JWT_SECRET must be set to at least 32 characters")
        return key


@lru_cache
def get_settings() -> Settings:
    return Settings()
