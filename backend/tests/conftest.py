"""Shared fixtures for tests that need a real PostgreSQL database.

They use a separate `<POSTGRES_DB>_test` database on the configured server, created on
first use, so the development data is never touched.
"""

import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from contextlib import asynccontextmanager
from typing import Annotated

import httpx
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

import manage
from app.api.deps import require
from app.core import config
from app.core.config import Settings
from app.core.policy import Action
from app.db import session as db_session
from app.db.base import Base
from app.main import CSRF_HEADER, CSRF_HEADER_VALUE, create_app
from app.models import User

ORIGIN = "https://testserver"
PASSWORD = "Passw0rd"
type Work[T] = Callable[[AsyncSession], Awaitable[T]]


class Database:
    """Runs short units of work against the test database from synchronous tests."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def run[T](self, work: Work[T]) -> T:
        async def go() -> T:
            engine = create_async_engine(self.settings.database_url, poolclass=NullPool)
            try:
                async with async_sessionmaker(engine, expire_on_commit=False)() as session:
                    result = await work(session)
                    await session.commit()
                    return result
            finally:
                await engine.dispose()

        return asyncio.run(go())

    def make_user(self, username: str, role: str = "staff", *, must_change: bool = False) -> None:
        async def work(session: AsyncSession) -> None:
            await manage.create_user(session, username, f"نام {username}", PASSWORD, role)
            user = await manage._require_user(session, username)
            user.must_change_password = must_change

        self.run(work)

    def user(self, username: str) -> User:
        return self.run(lambda session: manage._require_user(session, username))


async def _prepare(base: Settings, settings: Settings) -> None:
    admin = create_async_engine(
        base.database_url.set(database="postgres"),
        poolclass=NullPool,
        isolation_level="AUTOCOMMIT",
    )
    try:
        async with admin.connect() as connection:
            exists = await connection.scalar(
                text("SELECT 1 FROM pg_database WHERE datname = :name"),
                {"name": settings.postgres_db},
            )
            if not exists:
                await connection.execute(text(f'CREATE DATABASE "{settings.postgres_db}"'))
    finally:
        await admin.dispose()
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    try:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.drop_all)
            await connection.run_sync(Base.metadata.create_all)
    finally:
        await engine.dispose()


@pytest.fixture(scope="session")
def test_settings(tmp_path_factory: pytest.TempPathFactory) -> Settings:
    try:
        base = Settings()
    except ValidationError:
        pytest.skip("POSTGRES_* is not configured; run the tests inside the backend container")
    settings = base.model_copy(
        update={
            "postgres_db": f"{base.postgres_db}_test",
            "jwt_secret": SecretStr("test-only-secret-0123456789abcdef0123456789"),
            "settings_encryption_key": SecretStr("test-only-key-0123456789abcdef0123456789"),
            "cookie_secure": True,
            "media_dir": str(tmp_path_factory.mktemp("media")),
            "backup_dir": str(tmp_path_factory.mktemp("backups")),
            "backup_encryption_key": SecretStr("test-backup-key-0123456789abcdef0123456789"),
            "public_app_url": "",
        }
    )
    asyncio.run(_prepare(base, settings))
    return settings


@pytest.fixture
def db(test_settings: Settings, monkeypatch: pytest.MonkeyPatch) -> Database:
    database = Database(test_settings)
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    database.run(
        lambda session: session.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    )
    monkeypatch.setattr(db_session, "get_settings", lambda: test_settings)
    monkeypatch.setattr(manage, "get_settings", lambda: test_settings)
    return database


@pytest.fixture
def application(db: Database) -> FastAPI:
    app = create_app()
    app.dependency_overrides[config.get_settings] = lambda: db.settings

    @asynccontextmanager
    async def no_environment_workers(_: FastAPI) -> AsyncIterator[None]:
        # HTTP tests must not start schedulers using the developer's environment.
        # Worker/lifespan tests invoke jobs explicitly against isolated settings.
        try:
            yield
        finally:
            # Each TestClient owns a different event loop. Dispose its pooled
            # connections before that loop closes, as the real lifespan does.
            await db_session.dispose_engine()

    app.router.lifespan_context = no_environment_workers

    # Probe routes stand in for the business endpoints that later phases add.
    @app.get("/api/_probe/products")
    async def products(user: Annotated[User, Depends(require(Action.PRODUCT_READ))]) -> str:
        return user.role

    @app.get("/api/_probe/settings")
    async def settings(user: Annotated[User, Depends(require(Action.SETTINGS_MANAGE))]) -> str:
        return user.role

    return app


@pytest.fixture
def client(application: FastAPI) -> Iterator[TestClient]:
    headers = {"Origin": ORIGIN, CSRF_HEADER: CSRF_HEADER_VALUE}
    with TestClient(application, base_url=ORIGIN, headers=headers) as test_client:
        yield test_client


def login(client: TestClient, username: str, password: str = PASSWORD) -> httpx.Response:
    """Log in as a fresh device: earlier cookies on the client are discarded first."""
    client.cookies = httpx.Cookies()
    body = {"username": username, "password": password}
    response: httpx.Response = client.post("/api/auth/login", json=body)
    return response


def device(client: TestClient) -> httpx.Cookies:
    """Snapshot the client's cookies so a test can switch between devices."""
    return httpx.Cookies(client.cookies)
