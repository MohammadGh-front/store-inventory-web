from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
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
    # Encrypts secrets stored in `app_settings` (the Bale bot token now, S3 credentials in
    # P8). Any string is accepted; `app.core.crypto` derives a valid Fernet key from it,
    # the same way `jwt_key` only requires length, not a particular format (D61, D179).
    settings_encryption_key: SecretStr = Field(default=SecretStr(""))
    access_token_minutes: int = Field(default=15, gt=0)
    refresh_token_days: int = Field(default=7, gt=0)
    max_sessions_per_user: int = Field(default=3, gt=0)
    password_min_length: int = Field(default=8, ge=8)
    staff_daily_product_change_limit: int = Field(default=30, ge=1)
    lockout_threshold: int = Field(default=5, gt=0)
    lockout_minutes: int = Field(default=15, gt=0)
    # Keep true everywhere except plain-HTTP development from another device on the LAN.
    cookie_secure: bool = True
    cookie_samesite: Literal["lax", "strict"] = "lax"
    # Product images. A persistent volume in Compose; included in backups.
    developer_socket: str = ""
    media_dir: str = "/data/media"
    # Developer-only backup paths and limits. Missing key disables backup creation,
    # not the API; existing installations can configure P8 after upgrading.
    backup_dir: str = "/data/backups"
    backup_encryption_key: SecretStr = Field(default=SecretStr(""))
    backup_command_timeout_seconds: int = Field(default=1800, gt=0)
    backup_max_unpacked_bytes: int = Field(default=20 * 1024**3, gt=0)

    @property
    def backup_key(self) -> str:
        value = self.backup_encryption_key.get_secret_value()
        if len(value) < 32 or "\n" in value or "\r" in value:
            raise RuntimeError("BACKUP_ENCRYPTION_KEY needs at least 32 characters and no newlines")
        return value

    @property
    def backup_available(self) -> bool:
        try:
            _key = self.backup_key
        except RuntimeError:
            return False
        return True

    # The address customers reach the app at, such as http://192.168.1.10 or
    # https://shop.example.com. The guest catalog's QR code points to it (D169).
    public_app_url: str = ""

    @field_validator("public_app_url")
    @classmethod
    def _clean_public_app_url(cls, value: str) -> str:
        value = value.strip().rstrip("/")
        if value:
            parts = urlsplit(value)
            if parts.scheme not in ("http", "https") or not parts.netloc:
                raise ValueError("must look like http://192.168.1.10 or https://shop.example.com")
            if parts.query or parts.fragment:
                raise ValueError("must not contain `?` or `#`")
        return value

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

    @property
    def encryption_key(self) -> str:
        key = self.settings_encryption_key.get_secret_value()
        if len(key) < 32:
            raise RuntimeError("SETTINGS_ENCRYPTION_KEY must be set to at least 32 characters")
        return key


@lru_cache
def get_settings() -> Settings:
    return Settings()
