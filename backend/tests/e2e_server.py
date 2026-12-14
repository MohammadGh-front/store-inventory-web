"""Disposable E2E entry point. Production always imports app.main, never this module."""

import asyncio
import hashlib
import os
import subprocess
from datetime import date
from pathlib import Path
from shutil import copyfile

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core import backup_s3, bale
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
            for role in ("developer", "admin", "staff"):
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
                    code=987654321,
                    supplier="تأمین‌کننده محرمانه",
                    purchase_price=10000,
                    purchase_price_date=date(2026, 1, 1),
                    retail_price=20000,
                    retail_price_date=date(2026, 1, 1),
                    wholesale_price=18000,
                    wholesale_price_date=date(2026, 1, 1),
                )
            )
            await set_text(session, "catalog_enabled", "true")
            await session.commit()
    finally:
        await engine.dispose()


async def fake_bale(token: str, chat_id: str, message: str) -> None:
    # Fail closed if a protected value ever reaches the external boundary.
    if "987654321" in message or "تأمین‌کننده محرمانه" in message:
        raise AssertionError("Sensitive data in Bale payload")


def fake_s3(config: BackupConfig, path: Path, key: str, checksum: str) -> None:
    if hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
        raise AssertionError("S3 checksum mismatch")
    cloud = Path(settings.backup_dir) / "fake-s3"
    cloud.mkdir(exist_ok=True)
    copyfile(path, cloud / Path(key).name)


def fake_delete(config: BackupConfig, key: str) -> None:
    (Path(settings.backup_dir) / "fake-s3" / Path(key).name).unlink(missing_ok=True)


subprocess.run(["alembic", "upgrade", "head"], check=True)
Path(settings.media_dir).mkdir(parents=True, exist_ok=True)
Path(settings.backup_dir).mkdir(parents=True, exist_ok=True)
asyncio.run(seed())
backup_s3.upload = fake_s3
backup_s3.delete = fake_delete
bale._send = fake_bale

from app.main import app as app  # noqa: E402 -- install external-boundary fakes before startup
