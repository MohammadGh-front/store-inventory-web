"""Apply the full migration chain in a disposable database, never development data."""

import asyncio
import os
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

from sqlalchemy import inspect, text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import Settings


def test_backup_migration_up_and_down(test_settings: Settings) -> None:
    database = "backup_migration_" + uuid4().hex
    environment = os.environ | {
        "POSTGRES_DB": database,
        "POSTGRES_HOST": test_settings.postgres_host,
        "POSTGRES_PORT": str(test_settings.postgres_port),
        "POSTGRES_USER": test_settings.postgres_user,
        "POSTGRES_PASSWORD": test_settings.postgres_password.get_secret_value(),
    }

    async def create_or_drop(*, create: bool) -> None:
        engine = create_async_engine(
            test_settings.database_url.set(database="postgres"),
            poolclass=NullPool,
            isolation_level="AUTOCOMMIT",
        )
        try:
            async with engine.connect() as connection:
                # The identifier is a fixed prefix plus UUID hex, never user input.
                statement = (
                    f'CREATE DATABASE "{database}"'
                    if create
                    else f'DROP DATABASE "{database}" WITH (FORCE)'
                )
                await connection.execute(text(statement))
        finally:
            await engine.dispose()

    def migrate(*args: str) -> None:
        result = subprocess.run(
            [sys.executable, "-m", "alembic", *args],
            env=environment,
            cwd=Path(__file__).parent.parent,
            capture_output=True,
            timeout=60,
        )
        assert result.returncode == 0, "Migration failed in disposable database"

    async def check_tables() -> None:
        engine = create_async_engine(
            test_settings.database_url.set(database=database), poolclass=NullPool
        )
        try:
            async with engine.connect() as connection:
                names = await connection.run_sync(lambda sync: inspect(sync).get_table_names())
                assert {"backups", "backup_upload_outbox", "products", "users"} <= set(names)
        finally:
            await engine.dispose()

    asyncio.run(create_or_drop(create=True))
    try:
        migrate("upgrade", "head")
        asyncio.run(check_tables())
        migrate("downgrade", "0005_bale_outbox")
        migrate("upgrade", "head")
        asyncio.run(check_tables())
    finally:
        asyncio.run(create_or_drop(create=False))
