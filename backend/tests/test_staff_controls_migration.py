"""Upgrade populated disposable data; never rewrite prices, audit rows or settings."""

import asyncio
import os
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import Settings


def test_optional_retail_and_usage_migration_preserves_data(test_settings: Settings) -> None:
    name = "staff_migration_" + uuid4().hex
    environment = os.environ | {"POSTGRES_DB": name}

    async def database(create: bool) -> None:
        engine = create_async_engine(
            test_settings.database_url.set(database="postgres"),
            poolclass=NullPool,
            isolation_level="AUTOCOMMIT",
        )
        try:
            async with engine.connect() as connection:
                await connection.execute(
                    text(
                        f'CREATE DATABASE "{name}"'
                        if create
                        else f'DROP DATABASE "{name}" WITH (FORCE)'
                    )
                )
        finally:
            await engine.dispose()

    def migrate(target: str, *, downgrade: bool = False, succeeds: bool = True) -> None:
        result = subprocess.run(
            [sys.executable, "-m", "alembic", "downgrade" if downgrade else "upgrade", target],
            env=environment,
            cwd=Path(__file__).parent.parent,
            capture_output=True,
            timeout=60,
        )
        assert (result.returncode == 0) == succeeds, result.stderr.decode()

    async def stage(which: str) -> None:
        engine = create_async_engine(
            test_settings.database_url.set(database=name), poolclass=NullPool
        )
        try:
            async with engine.begin() as connection:
                if which == "seed":
                    await connection.execute(
                        text("""INSERT INTO users
                        (username,username_normalized,display_name,password_hash,role,
                        is_active,must_change_password,failed_login_count)
                        VALUES ('staff','staff','نام','original-hash','staff',true,false,0)""")
                    )
                    await connection.execute(
                        text("""INSERT INTO products
                        (name,name_normalized,retail_price,image,version,created_at,updated_at)
                        VALUES ('original','original','متن قیمت','retained.webp',7,now(),now())""")
                    )
                    await connection.execute(
                        text(
                            "INSERT INTO app_settings(key,value) "
                            "VALUES ('encrypted-sentinel','opaque-preserved')"
                        )
                    )
                    await connection.execute(
                        text("""INSERT INTO staff_product_change_events(user_id,action,created_at)
                        SELECT id,'updated',now() FROM users
                        UNION ALL SELECT id,'created',now() FROM users""")
                    )
                    await connection.execute(
                        text("""INSERT INTO staff_product_change_events(user_id,action,created_at)
                        SELECT id,'updated',now()-interval '2 days' FROM users""")
                    )
                else:
                    assert (
                        await connection.execute(
                            text("SELECT name,retail_price,image,version FROM products")
                        )
                    ).one() == ("original", "متن قیمت", "retained.webp", 7)
                    assert (
                        await connection.scalar(
                            text("SELECT value FROM app_settings WHERE key='encrypted-sentinel'")
                        )
                        == "opaque-preserved"
                    )
                    assert (
                        await connection.scalar(text("SELECT password_hash FROM users"))
                        == "original-hash"
                    )
                    assert (
                        await connection.scalar(
                            text("SELECT count(*) FROM staff_product_change_events")
                        )
                        == 3
                    )
                    assert (
                        await connection.scalar(text("SELECT change_count FROM staff_daily_usage"))
                        == 2
                    )
                    await connection.execute(text("UPDATE products SET retail_price=NULL"))
                    assert (
                        await connection.scalar(
                            text(
                                "SELECT is_nullable FROM information_schema.columns "
                                "WHERE table_name='products' AND column_name='retail_price'"
                            )
                        )
                        == "YES"
                    )
        finally:
            await engine.dispose()

    asyncio.run(database(True))
    try:
        migrate("0010_super_admin")
        asyncio.run(stage("seed"))
        migrate("head")
        asyncio.run(stage("verify"))
        migrate("0010_super_admin", downgrade=True, succeeds=False)
    finally:
        asyncio.run(database(False))
