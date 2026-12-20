"""Exercise real price/role migrations against populated disposable PostgreSQL."""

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
from app.core.security import hash_password


def test_text_and_super_admin_migrations_preserve_existing_data(test_settings: Settings) -> None:
    name = "feature_migration_" + uuid4().hex
    environment = os.environ | {"POSTGRES_DB": name}
    password_hash = hash_password("OriginalPass123")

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
        if not succeeds:
            assert "Cannot downgrade" in result.stderr.decode()

    async def stage(which: str) -> None:
        engine = create_async_engine(
            test_settings.database_url.set(database=name), poolclass=NullPool
        )
        try:
            async with engine.begin() as connection:
                if which == "seed":
                    for username, role in (("admin", "admin"), ("dev", "developer")):
                        await connection.execute(
                            text("""INSERT INTO users
                            (username,username_normalized,display_name,password_hash,role,is_active,must_change_password,failed_login_count)
                            VALUES (:username,:username,'amir',:password,:role,true,false,0)"""),
                            {"username": username, "password": password_hash, "role": role},
                        )
                    await connection.execute(
                        text("""INSERT INTO refresh_sessions
                        (id,user_id,token_hash,created_at,last_used_at,expires_at)
                        SELECT '11111111-1111-1111-1111-111111111111', id, :token,
                            now(), now(), now()+interval '1 day'
                        FROM users WHERE username='admin'"""),
                        {"token": "a" * 64},
                    )
                    await connection.execute(
                        text("""INSERT INTO products
                        (name,name_normalized,purchase_price,retail_price,wholesale_price,version,created_at,updated_at,deleted_at)
                        VALUES ('live','live',1000,68000,50000,1,now(),now(),NULL),
                               ('deleted','deleted',NULL,42,NULL,1,now(),now(),now())""")
                    )
                    await connection.execute(
                        text("""INSERT INTO product_history
                        (product_id,actor_id,action,field,old_value,new_value,created_at)
                        SELECT p.id,u.id,'updated','retail_price','50','68000',now()
                        FROM products p,users u
                        WHERE p.name='live' AND u.username='admin'""")
                    )
                    await connection.execute(
                        text(
                            "INSERT INTO app_settings(key,value) "
                            "VALUES ('encrypted-sentinel','opaque-preserved')"
                        )
                    )
                elif which == "prices":
                    rows = (
                        await connection.execute(
                            text(
                                "SELECT purchase_price, retail_price, wholesale_price, "
                                "pg_typeof(retail_price)::text, deleted_at IS NOT NULL "
                                "FROM products ORDER BY id"
                            )
                        )
                    ).all()
                    assert [tuple(row) for row in rows] == [
                        ("1000", "68000", "50000", "text", False),
                        (None, "42", None, "text", True),
                    ]
                    await connection.execute(
                        text("UPDATE products SET retail_price='تماس بگیرید' WHERE name='deleted'")
                    )
                elif which == "check_failed_downgrade":
                    assert (
                        await connection.scalar(
                            text("SELECT retail_price FROM products WHERE name='deleted'")
                        )
                        == "تماس بگیرید"
                    )
                elif which == "roles":
                    users = (
                        await connection.execute(
                            text(
                                "SELECT username,role,password_hash,must_change_password "
                                "FROM users ORDER BY id"
                            )
                        )
                    ).all()
                    assert [tuple(row) for row in users] == [
                        ("admin", "super_admin", password_hash, False),
                        ("dev", "developer", password_hash, False),
                    ]
                    assert (
                        await connection.scalar(text("SELECT count(*) FROM refresh_sessions")) == 0
                    )
                    assert (
                        await connection.scalar(
                            text(
                                "SELECT count(*) FROM security_events "
                                "WHERE event_type='role_changed'"
                            )
                        )
                        == 1
                    )
                    assert (
                        await connection.execute(
                            text("SELECT old_value,new_value FROM product_history")
                        )
                    ).one() == ("50", "68000")
                    assert (
                        await connection.scalar(
                            text("SELECT value FROM app_settings WHERE key='encrypted-sentinel'")
                        )
                        == "opaque-preserved"
                    )
        finally:
            await engine.dispose()

    asyncio.run(database(True))
    try:
        migrate("0008_product_code_text")
        asyncio.run(stage("seed"))
        migrate("0009_text_prices_staff_events")
        asyncio.run(stage("prices"))
        migrate("0008_product_code_text", downgrade=True, succeeds=False)
        asyncio.run(stage("check_failed_downgrade"))
        migrate("head")
        asyncio.run(stage("roles"))
        migrate("0009_text_prices_staff_events", downgrade=True, succeeds=False)
        asyncio.run(stage("roles"))
    finally:
        asyncio.run(database(False))
