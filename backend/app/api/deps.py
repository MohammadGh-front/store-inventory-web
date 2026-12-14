import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.policy import Action, Role, can
from app.core.security import now_utc, read_access_token
from app.db.session import get_session
from app.models import RefreshSession, User

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"

SessionDep = Annotated[AsyncSession, Depends(get_session)]
SettingsDep = Annotated[Settings, Depends(get_settings)]


def api_error(status_code: int, code: str, **extra: object) -> HTTPException:
    """Errors carry a stable `code`; the frontend maps codes to Persian messages."""
    return HTTPException(status_code=status_code, detail={"code": code, **extra})


@dataclass(frozen=True)
class AuthContext:
    user: User
    session_id: uuid.UUID


async def get_auth(request: Request, session: SessionDep, settings: SettingsDep) -> AuthContext:
    """Authenticate the request from its access cookie.

    The session row and the account are re-read on every request, so a revoked
    session or a deactivated account is refused immediately (D121).
    """
    if isinstance(cached := getattr(request.state, "developer_auth", None), AuthContext):
        return cached
    unauthenticated = api_error(status.HTTP_401_UNAUTHORIZED, "not_authenticated")
    token = request.cookies.get(ACCESS_COOKIE)
    session_id = read_access_token(token, settings) if token else None
    if session_id is None:
        raise unauthenticated
    user = (
        await session.scalars(
            select(User)
            .join(RefreshSession, RefreshSession.user_id == User.id)
            .where(
                RefreshSession.id == session_id,
                RefreshSession.expires_at > now_utc(),
                User.is_active,
            )
        )
    ).one_or_none()
    if user is None:
        raise unauthenticated
    return AuthContext(user=user, session_id=session_id)


AuthDep = Annotated[AuthContext, Depends(get_auth)]


def require(action: Action) -> Callable[[AuthContext], Awaitable[User]]:
    """Dependency for every protected business endpoint: `Depends(require(Action.X))`."""

    async def dependency(auth: AuthDep) -> User:
        if auth.user.must_change_password:
            raise api_error(status.HTTP_403_FORBIDDEN, "password_change_required")
        if not can(Role(auth.user.role), action):
            raise api_error(status.HTTP_403_FORBIDDEN, "forbidden")
        return auth.user

    return dependency
