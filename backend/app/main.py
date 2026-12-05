import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from urllib.parse import urlsplit

from fastapi import FastAPI, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from app import __version__
from app.api.auth import router as auth_router
from app.api.backups import router as backups_router
from app.api.bale_outbox import router as bale_outbox_router
from app.api.health import router as health_router
from app.api.products import router as products_router
from app.api.settings import router as settings_router
from app.core import backup_restore
from app.core.config import get_settings
from app.core.scheduler import finish_jobs, start_scheduler
from app.db.session import dispose_engine

_SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
CSRF_HEADER = "X-Requested-With"
CSRF_HEADER_VALUE = "XMLHttpRequest"
_CHARACTER_NOT_IN_REPERTOIRE = "22021"  # PostgreSQL error code


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    presence_engine = create_async_engine(settings.database_url, poolclass=NullPool)
    try:
        async with (
            presence_engine.connect() as connection,
            backup_restore.api_presence(connection, settings),
        ):
            scheduler = start_scheduler()
            try:
                yield
            finally:
                scheduler.shutdown(wait=False)
                # AsyncIOScheduler schedules its shutdown callback on the loop.
                # Let it cancel pending wrappers before taking the active-job snapshot.
                await asyncio.sleep(0)
                await finish_jobs()
    finally:
        await presence_engine.dispose()
        await dispose_engine()


async def csrf_guard(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Refuse state-changing requests that did not come from our own frontend (D124).

    A cross-site page cannot set a custom header without a CORS preflight (none is
    allowed here), and its Origin never equals our Host. The reverse proxy must pass
    the browser's Host header through unchanged.
    """
    if request.method not in _SAFE_METHODS:
        origin = urlsplit(request.headers.get("origin", "")).netloc.lower()
        host = request.headers.get("host", "").lower()
        same_origin = bool(origin) and origin == host
        if not same_origin or request.headers.get(CSRF_HEADER) != CSRF_HEADER_VALUE:
            return JSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content={"detail": {"code": "csrf_failed"}},
            )
    return await call_next(request)


async def refuse_unstorable_text(_: Request, error: Exception) -> Response:
    """PostgreSQL text cannot hold a NUL character. Wherever one is sent (a search, a
    product name, a username), answer like other invalid input instead of a server error.
    """
    if getattr(getattr(error, "orig", None), "sqlstate", None) != _CHARACTER_NOT_IN_REPERTOIRE:
        raise error
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": {"code": "invalid_text"}},
    )


def create_app() -> FastAPI:
    application = FastAPI(title="Store Inventory API", version=__version__, lifespan=lifespan)
    application.middleware("http")(csrf_guard)
    application.add_exception_handler(DBAPIError, refuse_unstorable_text)
    application.include_router(health_router)
    application.include_router(auth_router)
    application.include_router(products_router)
    application.include_router(settings_router)
    application.include_router(bale_outbox_router)
    application.include_router(backups_router)
    return application


app = create_app()
