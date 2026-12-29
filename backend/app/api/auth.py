import math
from datetime import timedelta

from fastapi import APIRouter, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    ACCESS_COOKIE,
    REFRESH_COOKIE,
    AuthDep,
    SessionDep,
    SettingsDep,
    api_error,
)
from app.core.accounts import find_user, record_event, revoke_sessions, start_session
from app.core.config import Settings
from app.core.policy import PERMISSIONS, Role
from app.core.product_access import product_hidden
from app.core.security import (
    create_access_token,
    hash_password,
    hash_token,
    now_utc,
    password_problems,
    verify_password,
)
from app.models import RefreshSession, User

router = APIRouter(prefix="/api/auth", tags=["auth"])

_ACCESS_PATH = "/api"
_REFRESH_PATH = "/api/auth"


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    username: str
    display_name: str
    role: str
    must_change_password: bool
    permissions: list[str]
    # Fields this account never receives or may write, so forms can leave them out.
    hidden_fields: list[str]


async def _user_out(user: User, session: AsyncSession) -> UserOut:
    return UserOut(
        username=user.username,
        display_name=user.display_name,
        role=user.role,
        must_change_password=user.must_change_password,
        permissions=sorted(PERMISSIONS[Role(user.role)]),
        hidden_fields=sorted(await product_hidden(session, Role(user.role))),
    )


def _source(request: Request) -> str:
    return request.client.host if request.client else ""


def _set_cookies(
    response: Response, access: str, refresh: str, settings: Settings, *, developer: bool = False
) -> None:
    if developer:
        response.set_cookie(
            "developer_session",
            refresh,
            max_age=settings.refresh_token_days * 86400,
            path="/developer",
            httponly=True,
            secure=settings.cookie_secure,
            samesite=settings.cookie_samesite,
        )
    response.set_cookie(
        ACCESS_COOKIE,
        access,
        max_age=settings.access_token_minutes * 60,
        path=_ACCESS_PATH,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
    )
    response.set_cookie(
        REFRESH_COOKIE,
        refresh,
        max_age=settings.refresh_token_days * 86400,
        path=_REFRESH_PATH,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
    )


def _clear_cookies(response: Response, settings: Settings) -> None:
    for name, path in (
        (ACCESS_COOKIE, _ACCESS_PATH),
        (REFRESH_COOKIE, _REFRESH_PATH),
        ("developer_session", "/developer"),
    ):
        response.delete_cookie(
            name,
            path=path,
            httponly=True,
            secure=settings.cookie_secure,
            samesite=settings.cookie_samesite,
        )


@router.post("/login")
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    settings: SettingsDep,
) -> UserOut:
    source = _source(request)
    now = now_utc()
    user = await find_user(session, body.username, lock=True)

    if user is None or not user.is_active:
        # Same message and similar timing as a wrong password (D127).
        verify_password(body.password, None)
        record_event(session, "login_failed", username=body.username, source=source)
        await session.commit()
        raise api_error(status.HTTP_401_UNAUTHORIZED, "invalid_credentials")

    if user.locked_until is not None and user.locked_until > now:
        record_event(session, "login_failed", user=user, source=source)
        minutes = math.ceil((user.locked_until - now).total_seconds() / 60)
        await session.commit()
        raise api_error(status.HTTP_423_LOCKED, "account_locked", retry_after_minutes=minutes)

    if not verify_password(body.password, user.password_hash):
        user.failed_login_count += 1
        if user.failed_login_count < settings.lockout_threshold:
            record_event(session, "login_failed", user=user, source=source)
            await session.commit()
            raise api_error(status.HTTP_401_UNAUTHORIZED, "invalid_credentials")
        user.failed_login_count = 0
        user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
        record_event(session, "account_locked", user=user, source=source)
        await session.commit()
        raise api_error(
            status.HTTP_423_LOCKED,
            "account_locked",
            retry_after_minutes=settings.lockout_minutes,
        )

    user.failed_login_count = 0
    user.locked_until = None
    device, refresh_token = await start_session(session, user, settings)
    record_event(session, "login_success", user=user, source=source)
    result = await _user_out(user, session)
    access_token = create_access_token(user.id, device.id, settings)
    await session.commit()
    _set_cookies(
        response, access_token, refresh_token, settings, developer=user.role == Role.DEVELOPER
    )
    return result


@router.post("/refresh")
async def refresh(
    request: Request, response: Response, session: SessionDep, settings: SettingsDep
) -> UserOut:
    """Issue a new access token and slide the session's expiry forward (D122)."""
    token = request.cookies.get(REFRESH_COOKIE)
    now = now_utc()
    device = user = None
    if token:
        device = (
            await session.scalars(
                select(RefreshSession).where(
                    RefreshSession.token_hash == hash_token(token),
                    RefreshSession.expires_at > now,
                )
            )
        ).one_or_none()
    if device is not None:
        user = await session.get(User, device.user_id)
    if token is None or device is None or user is None or not user.is_active:
        raise api_error(status.HTTP_401_UNAUTHORIZED, "not_authenticated")
    device.last_used_at = now
    device.expires_at = now + timedelta(days=settings.refresh_token_days)
    result = await _user_out(user, session)
    access_token = create_access_token(user.id, device.id, settings)
    await session.commit()
    # ponytail: the refresh token is not rotated, so two tabs refreshing at once cannot
    # log each other out. Add rotation with a short grace window if token theft from the
    # httpOnly cookie ever becomes a realistic threat.
    _set_cookies(response, access_token, token, settings, developer=user.role == Role.DEVELOPER)
    return result


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    request: Request, response: Response, session: SessionDep, settings: SettingsDep
) -> None:
    """Always succeeds, so a stale browser can still clear its cookies."""
    token = request.cookies.get(REFRESH_COOKIE)
    if token:
        device = (
            await session.scalars(
                select(RefreshSession).where(RefreshSession.token_hash == hash_token(token))
            )
        ).one_or_none()
        if device is not None:
            user = await session.get(User, device.user_id)
            record_event(session, "logout", user=user, source=_source(request))
            await session.delete(device)
            await session.commit()
    _clear_cookies(response, settings)


@router.get("/me")
async def me(auth: AuthDep, session: SessionDep) -> UserOut:
    return await _user_out(auth.user, session)


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
async def change_password(
    body: ChangePasswordRequest,
    request: Request,
    auth: AuthDep,
    session: SessionDep,
    settings: SettingsDep,
) -> None:
    user = auth.user
    if not verify_password(body.current_password, user.password_hash):
        raise api_error(status.HTTP_400_BAD_REQUEST, "invalid_current_password")
    problems = password_problems(body.new_password, settings)
    if body.new_password == body.current_password:
        problems.append("same_as_current")
    if problems:
        raise api_error(status.HTTP_422_UNPROCESSABLE_CONTENT, "weak_password", problems=problems)
    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    # The device used for the change stays logged in; every other device is signed out (D117).
    await revoke_sessions(session, user.id, keep=auth.session_id)
    record_event(session, "password_changed", user=user, source=_source(request))
    await session.commit()
