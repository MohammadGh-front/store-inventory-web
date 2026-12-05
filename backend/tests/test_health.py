import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from types import TracebackType
from typing import Self, cast

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy.ext.asyncio import AsyncEngine
from sqlalchemy.sql.elements import TextClause

from app import main
from app.core import backup_restore
from app.core.config import Settings
from app.db import session as db_session
from app.main import create_app


@pytest.fixture(autouse=True)
def unit_startup(monkeypatch: pytest.MonkeyPatch) -> None:
    # Health unit tests replace database readiness themselves. Startup's real
    # presence interlocks are covered separately against isolated PostgreSQL.
    configured = Settings(
        postgres_user="unit", postgres_password=SecretStr("unit"), postgres_db="unit"
    )
    monkeypatch.setattr(main, "get_settings", lambda: configured)
    engine = FakeEngine()
    monkeypatch.setattr(main, "create_async_engine", lambda *_args, **_kwargs: engine)

    @asynccontextmanager
    async def presence(*_args: object) -> AsyncIterator[None]:
        yield

    monkeypatch.setattr(backup_restore, "api_presence", presence)

    class NoJobs:
        def shutdown(self, *, wait: bool) -> None:
            pass

    monkeypatch.setattr(main, "start_scheduler", NoJobs)


@pytest.fixture
def settings(monkeypatch: pytest.MonkeyPatch) -> Settings:
    # These tests check the built-in defaults, so the environment must not override them.
    for name in ("POSTGRES_HOST", "POSTGRES_PORT", "HEALTH_DB_TIMEOUT_SECONDS"):
        monkeypatch.delenv(name, raising=False)
    configured = Settings(
        postgres_user="inventory-test",
        postgres_password=SecretStr("fake-test-password@/:?#%"),
        postgres_db="inventory-test",
    )
    monkeypatch.setattr(db_session, "get_settings", lambda: configured)
    return configured


def test_health_success() -> None:
    application = create_app()

    async def connected() -> bool:
        return True

    application.dependency_overrides[db_session.check_database] = connected
    with TestClient(application) as client:
        response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": "1.0.0", "database": "connected"}


def test_health_failure() -> None:
    application = create_app()

    async def disconnected() -> bool:
        return False

    application.dependency_overrides[db_session.check_database] = disconnected
    with TestClient(application) as client:
        response = client.get("/api/health")

    assert response.status_code == 503
    assert response.json() == {
        "status": "error",
        "version": "1.0.0",
        "database": "disconnected",
    }


class FakeConnection:
    def __init__(self) -> None:
        self.statements: list[str] = []

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc_value: BaseException | None,
        traceback: TracebackType | None,
    ) -> None:
        return None

    async def execute(self, statement: TextClause) -> None:
        self.statements.append(str(statement))


class FakeEngine:
    def __init__(self) -> None:
        self.connection = FakeConnection()
        self.disposed = False

    def connect(self) -> FakeConnection:
        return self.connection

    async def dispose(self) -> None:
        self.disposed = True


def test_check_database_runs_select_one(
    monkeypatch: pytest.MonkeyPatch, settings: Settings
) -> None:
    engine = FakeEngine()
    monkeypatch.setattr(db_session, "get_engine", lambda: cast(AsyncEngine, engine))

    assert asyncio.run(db_session.check_database()) is True
    assert engine.connection.statements == ["SELECT 1"]


def test_check_database_exception_hides_secrets(
    monkeypatch: pytest.MonkeyPatch, settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    secret = settings.postgres_password.get_secret_value()

    async def failed_query() -> None:
        raise RuntimeError(f"Could not connect with password {secret}")

    monkeypatch.setattr(db_session, "_execute_health_query", failed_query)
    with caplog.at_level(logging.WARNING):
        assert asyncio.run(db_session.check_database()) is False

    assert "Database health check failed" in caplog.text
    assert secret not in caplog.text
    assert all(record.exc_info is None for record in caplog.records)


def test_check_database_timeout(
    monkeypatch: pytest.MonkeyPatch, settings: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    settings.health_db_timeout_seconds = 0.01
    cancelled = False

    async def stalled_query() -> None:
        nonlocal cancelled
        try:
            await asyncio.sleep(1)
        finally:
            cancelled = True

    monkeypatch.setattr(db_session, "_execute_health_query", stalled_query)
    with caplog.at_level(logging.WARNING):
        assert asyncio.run(db_session.check_database()) is False

    assert cancelled
    assert "Database health check failed" in caplog.text


def test_settings_url_preserves_special_characters(settings: Settings) -> None:
    url = settings.database_url
    assert url.drivername == "postgresql+asyncpg"
    assert url.password == settings.postgres_password.get_secret_value()
    assert settings.postgres_password.get_secret_value() not in str(url)
    assert settings.postgres_password.get_secret_value() not in repr(settings)
    assert url.host == "db"
    assert url.port == 5432
    assert settings.health_db_timeout_seconds == 3.0


def test_app_factory_does_not_require_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ("POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB"):
        monkeypatch.delenv(name, raising=False)

    def unexpected_settings() -> Settings:
        raise AssertionError("App startup must not create database settings eagerly")

    monkeypatch.setattr(db_session, "get_settings", unexpected_settings)
    application = create_app()
    assert application.title == "Store Inventory API"
    assert application.version == "1.0.0"
    # Factory/schema construction remains lazy. Actual ASGI startup now acquires
    # the restore-presence lease and deliberately requires server configuration.
    assert application.openapi()["info"]["title"] == "Store Inventory API"


def test_lifespan_disposes_engine(monkeypatch: pytest.MonkeyPatch) -> None:
    engine = FakeEngine()
    monkeypatch.setattr(db_session, "_engine", cast(AsyncEngine, engine))
    monkeypatch.setattr(db_session, "_session_factory", None)

    with TestClient(create_app()):
        assert not engine.disposed

    assert engine.disposed
    assert db_session._engine is None
    assert db_session._session_factory is None


def test_module_exposes_app() -> None:
    assert main.app.title == "Store Inventory API"
    assert main.app.version == "1.0.0"
