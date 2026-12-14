"""Conceal privileged routes before body parsing, CSRF checks, or routing."""

import logging
from collections.abc import Awaitable, Callable
from contextlib import ExitStack
from pathlib import Path

import portalocker
from fastapi import HTTPException, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import select

from app.api.deps import AuthContext, get_auth
from app.core.accounts import record_event
from app.core.backup_archive import ArchiveError
from app.core.backup_restore import filesystem_presence
from app.core.config import get_settings
from app.core.policy import is_developer
from app.core.security import hash_token, now_utc
from app.db.session import get_session_factory
from app.models import RefreshSession, User

logger = logging.getLogger(__name__)


def protected_path(path: str) -> bool:
    return any(
        path == root or path.startswith(root + "/") for root in ("/api/developer", "/api/backups")
    )


async def guard(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    if not protected_path(request.url.path):
        return await call_next(request)
    denied = JSONResponse(
        {"detail": {"code": "not_found"}}, status_code=404, headers={"Cache-Control": "no-store"}
    )
    settings_factory = request.app.dependency_overrides.get(get_settings, get_settings)
    settings = settings_factory()
    try:
        async with get_session_factory()() as session:
            auth = None
            try:
                auth = await get_auth(request, session, settings)
            except HTTPException:
                # Only the internal nginx gate accepts the path-scoped developer cookie.
                # It is an opaque refresh-session secret, never a trusted role claim.
                token = request.cookies.get("developer_session")
                if request.url.path == "/api/developer/access" and token:
                    result = (
                        await session.execute(
                            select(User, RefreshSession.id)
                            .join(RefreshSession, RefreshSession.user_id == User.id)
                            .where(
                                RefreshSession.token_hash == hash_token(token),
                                RefreshSession.expires_at > now_utc(),
                                User.is_active,
                            )
                        )
                    ).one_or_none()
                    if result:
                        auth = AuthContext(user=result[0], session_id=result[1])
            if auth is None or not is_developer(auth.user.role):
                record_event(
                    session,
                    "developer_access_denied",
                    user=auth.user if auth else None,
                    source=request.client.host if request.client else "",
                    details={
                        "method": request.method,
                        "area": "backups"
                        if request.url.path.startswith("/api/backups")
                        else "developer",
                    },
                )
                # Do not race a stopped-API restore just to insert a denial event.
                # Edge logs and the safe fallback warning retain denial evidence.
                with ExitStack() as audit_stack:
                    if settings.developer_socket:
                        directory = Path(settings.developer_socket).parent
                        if any(
                            (directory / name).exists()
                            for name in ("maintenance.json", "blocked.json")
                        ):
                            raise OSError("maintenance_active")
                        barrier = audit_stack.enter_context((directory / "request.lock").open("rb"))
                        portalocker.lock(barrier, portalocker.LOCK_SH | portalocker.LOCK_NB)
                        if any(
                            (directory / name).exists()
                            for name in ("maintenance.json", "blocked.json")
                        ):
                            raise OSError("maintenance_active")
                    audit_stack.enter_context(filesystem_presence(settings, shared=True))
                    await session.commit()
                return denied
            request.state.developer_auth = auth
    except Exception:
        # Fail closed without logging driver errors, tokens, body or query strings.
        logger.warning("Developer access denied; security audit database unavailable")
        return denied
    with ExitStack() as stack:
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            try:
                if settings.developer_socket:
                    directory = Path(settings.developer_socket).parent
                    if any(
                        (directory / name).exists() for name in ("maintenance.json", "blocked.json")
                    ):
                        raise OSError("maintenance_active")
                    barrier = stack.enter_context((directory / "request.lock").open("rb"))
                    portalocker.lock(barrier, portalocker.LOCK_SH | portalocker.LOCK_NB)
                    if any(
                        (directory / name).exists() for name in ("maintenance.json", "blocked.json")
                    ):
                        raise OSError("maintenance_active")
                stack.enter_context(filesystem_presence(settings, shared=True))
            except (OSError, portalocker.exceptions.LockException, ArchiveError):
                return JSONResponse(
                    {"detail": {"code": "maintenance_in_progress"}}, status_code=503
                )
        response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    return response


async def control_writes(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Drain even login/password/session writes in the independent control service."""
    if request.method in {"GET", "HEAD", "OPTIONS"}:
        return await call_next(request)
    factory = request.app.dependency_overrides.get(get_settings, get_settings)
    settings = factory()
    with ExitStack() as stack:
        try:
            if settings.developer_socket:
                directory = Path(settings.developer_socket).parent
                if any(
                    (directory / name).exists() for name in ("maintenance.json", "blocked.json")
                ):
                    raise OSError("maintenance_active")
                barrier = stack.enter_context((directory / "request.lock").open("rb"))
                portalocker.lock(barrier, portalocker.LOCK_SH | portalocker.LOCK_NB)
                if any(
                    (directory / name).exists() for name in ("maintenance.json", "blocked.json")
                ):
                    raise OSError("maintenance_active")
            stack.enter_context(filesystem_presence(settings, shared=True))
        except (OSError, portalocker.exceptions.LockException, ArchiveError):
            return JSONResponse({"detail": {"code": "maintenance_in_progress"}}, status_code=503)
        return await call_next(request)
