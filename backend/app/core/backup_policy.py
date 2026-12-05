"""Central backup policy and encrypted operational settings (README §8)."""

from datetime import time, timedelta
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.app_settings import get_text, set_text
from app.core.config import Settings
from app.core.crypto import decrypt, encrypt
from app.core.security import now_utc

MASK = "********"
CONFIG_KEY = "backup_config"
SCHEDULED_ATTEMPTS = 3
MANUAL_ATTEMPTS = 1
BACKUP_RETRY_SECONDS = 15 * 60
S3_ATTEMPTS = 3
S3_RETRY_SECONDS = 5 * 60
MIN_FREE_FRACTION = 0.10
SAFETY_DAYS = 30
WRITE_DRAIN_SECONDS = 30
S3_ALERT_ACTIVE = "s3_failure_alert_active"
S3_ALERT_START = "s3_failure_alert_start"
S3_ALERT_DELIVERED = "s3_failure_alert_delivered"
S3_RECOVERY_DUE = "s3_recovery_due"


class BackupConfig(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    time: str = "02:00"
    timezone: str = "Asia/Tehran"
    retention_days: int = Field(default=30, gt=0)
    s3_enabled: StrictBool = False
    s3_endpoint: str = ""
    s3_bucket: str = Field(default="", max_length=63)
    s3_region: str = Field(default="us-east-1", min_length=1, max_length=100)
    s3_access_key: str = Field(default="", max_length=1024)
    s3_secret_key: str = Field(default="", max_length=4096)

    @field_validator("time")
    @classmethod
    def valid_time(cls, value: str) -> str:
        if len(value) != 5 or time.fromisoformat(value).strftime("%H:%M") != value:
            raise ValueError("use HH:MM")
        return value

    @field_validator("timezone")
    @classmethod
    def valid_zone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (ValueError, ZoneInfoNotFoundError) as error:
            raise ValueError("use an IANA timezone") from error
        return value

    @field_validator("retention_days")
    @classmethod
    def valid_retention(cls, value: int) -> int:
        try:
            now_utc() - timedelta(days=value)
        except OverflowError as error:
            raise ValueError("retention exceeds the supported date range") from error
        return value

    @field_validator("s3_endpoint")
    @classmethod
    def valid_endpoint(cls, value: str) -> str:
        if value:
            parts = urlsplit(value)
            if (
                parts.scheme not in {"http", "https"}
                or not parts.hostname
                or parts.username
                or parts.password
                or parts.query
                or parts.fragment
            ):
                raise ValueError("use an HTTP(S) endpoint without credentials or query")
        return value.rstrip("/")

    @property
    def s3_configured(self) -> bool:
        return bool(
            self.s3_enabled
            and self.s3_endpoint
            and self.s3_bucket
            and self.s3_access_key
            and self.s3_secret_key
        )

    def masked(self) -> dict[str, object]:
        values = self.model_dump()
        for field in ("s3_access_key", "s3_secret_key"):
            values[field] = MASK if values[field] else ""
        return values


async def read_config(session: AsyncSession, settings: Settings) -> BackupConfig:
    value = await get_text(session, CONFIG_KEY)
    if not value:
        return BackupConfig()
    # Encrypt the whole configuration: neither access nor secret keys are plaintext.
    plain = decrypt(value, settings)
    if not plain:
        raise ValueError("backup_settings_unreadable")
    return BackupConfig.model_validate_json(plain)


async def save_config(session: AsyncSession, settings: Settings, config: BackupConfig) -> None:
    await set_text(session, CONFIG_KEY, encrypt(config.model_dump_json(), settings))
