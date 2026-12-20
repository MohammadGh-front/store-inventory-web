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

    def migrate(*args: str, succeeds: bool = True) -> None:
        result = subprocess.run(
            [sys.executable, "-m", "alembic", *args],
            env=environment,
            cwd=Path(__file__).parent.parent,
            capture_output=True,
            timeout=60,
        )
        assert (result.returncode == 0) == succeeds, result.stderr.decode()
        if not succeeds:
            assert "Cannot downgrade" in result.stderr.decode()

    async def product_transition(stage: str) -> None:
        engine = create_async_engine(
            test_settings.database_url.set(database=database), poolclass=NullPool
        )
        try:
            async with engine.begin() as connection:
                if stage == "seed":
                    await connection.execute(
                        text("""
                        INSERT INTO products (name, name_normalized, code, retail_price,
                            retail_price_date, wholesale_price_date, version, created_at,
                            updated_at, deleted_at)
                        VALUES ('old', 'old', 987654321, 50, '2020-01-01', '2020-02-02',
                            1, now(), now(), now())
                    """)
                    )
                elif stage == "check":
                    row = (
                        await connection.execute(
                            text("""
                        SELECT code, pg_typeof(code)::text, retail_price_date::text,
                            wholesale_price_date::text, deleted_at IS NOT NULL FROM products
                    """)
                        )
                    ).one()
                    assert tuple(row) == ("987654321", "text", "2020-01-01", "2020-02-02", True)
                    await connection.execute(text("UPDATE products SET code = '001-آذین/#%'"))
                elif stage == "cleanup":
                    assert (
                        await connection.scalar(text("SELECT code FROM products")) == "001-آذین/#%"
                    )
                    await connection.execute(text("DELETE FROM products"))
        finally:
            await engine.dispose()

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
        migrate("upgrade", "0007_developer_role")
        asyncio.run(product_transition("seed"))
        migrate("upgrade", "head")
        asyncio.run(product_transition("check"))
        migrate("downgrade", "0007_developer_role", succeeds=False)
        asyncio.run(product_transition("cleanup"))
        asyncio.run(check_tables())
        migrate("downgrade", "0005_bale_outbox")
        migrate("upgrade", "head")
        asyncio.run(check_tables())
    finally:
        asyncio.run(create_or_drop(create=False))
