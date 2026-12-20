"""Disposable E2E entry point. Production always imports app.main, never this module."""

import asyncio
import hashlib
import os
import subprocess
from datetime import UTC, date, datetime
from pathlib import Path
from shutil import copyfile

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core import backup_s3, bale, developer_backups
from app.core.app_settings import set_text
from app.core.backup_policy import BackupConfig
from app.core.config import get_settings
from app.core.security import hash_password
from app.core.text import normalize_name
from app.models import Product, User

settings = get_settings()
if os.environ.get("E2E_TEST_RUN") != "1" or settings.postgres_db != "store_inventory_e2e":
    raise RuntimeError("E2E server requires E2E_TEST_RUN=1 and store_inventory_e2e")
if not settings.media_dir.startswith("/tmp/inventory-e2e/") or not settings.backup_dir.startswith(
    "/tmp/inventory-e2e/"
):
    raise RuntimeError("E2E files must use disposable /tmp/inventory-e2e paths")


async def seed() -> None:
    engine = create_async_engine(settings.database_url)
    try:
        async with async_sessionmaker(engine)() as session:
            if await session.scalar(select(User.id).limit(1)) is not None:
                return
            for role in ("developer", "super_admin", "admin", "staff"):
                session.add(
                    User(
                        username=f"e2e-{role}",
                        username_normalized=f"e2e-{role}",
                        display_name=f"آزمایش {role}",
                        password_hash=hash_password("E2ePassw0rd!"),
                        role=role,
                        must_change_password=False,
                    )
                )
            session.add(
                Product(
                    name="شیر کم چرب آزمایشی",
                    name_normalized=normalize_name("شیر کم چرب آزمایشی"),
                    code="987654321",
                    supplier="تأمین‌کننده محرمانه",
                    purchase_price="10000",
                    dollar_price="PRIVATE-USD",
                    purchase_price_date=date(2026, 1, 1),
                    retail_price="20000",
                    retail_price_date=date(2026, 1, 1),
                    wholesale_price="18000",
                    wholesale_price_date=date(2026, 1, 1),
                )
            )
            await set_text(session, "catalog_enabled", "true")
            await session.commit()
    finally:
        await engine.dispose()


async def fake_bale(token: str, chat_id: str, message: str) -> None:
    # Fail closed if a protected value ever reaches the external boundary.
    if "987654321" in message or "تأمین‌کننده محرمانه" in message or "PRIVATE-USD" in message:
        raise AssertionError("Sensitive data in Bale payload")


def fake_s3(config: BackupConfig, path: Path, key: str, checksum: str) -> None:
    if hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
        raise AssertionError("S3 checksum mismatch")
    cloud = Path(settings.backup_dir) / "fake-s3"
    destination = cloud / key
    destination.parent.mkdir(exist_ok=True, parents=True)
    copyfile(path, destination)


def fake_delete(config: BackupConfig, key: str) -> None:
    (Path(settings.backup_dir) / "fake-s3" / key).unlink(missing_ok=True)


def fake_offsite(config: BackupConfig, cursor: str | None = None) -> dict[str, object]:
    root = Path(settings.backup_dir) / "fake-s3"
    return {
        "items": [
            {
                "object_key": path.relative_to(root).as_posix(),
                "size": path.stat().st_size,
                "modified_at": datetime.fromtimestamp(path.stat().st_mtime, UTC).isoformat(),
            }
            for path in sorted(root.glob("backups/*/*.gpg"))
        ][:100],
        "next_cursor": None,
    }


subprocess.run(["alembic", "upgrade", "head"], check=True)
Path(settings.media_dir).mkdir(parents=True, exist_ok=True)
Path(settings.backup_dir).mkdir(parents=True, exist_ok=True)
asyncio.run(seed())
backup_s3.upload = fake_s3
backup_s3.delete = fake_delete
developer_backups.list_offsite = fake_offsite
bale._send = fake_bale

from app.main import app as app  # noqa: E402 -- install external-boundary fakes before startup
