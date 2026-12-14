"""Developer-only management. The outer gate conceals even malformed requests."""

from datetime import timedelta
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import func, select

from app.api.deps import SessionDep, SettingsDep, api_error, require
from app.core import host_client
from app.core.accounts import record_event
from app.core.policy import Action, is_developer
from app.core.security import now_utc, verify_password
from app.models import BaleOutbox, Product, RefreshSession, SecurityEvent, User

router = APIRouter(prefix="/api/developer", tags=["developer"])
Developer = Annotated[User, Depends(require(Action.DEVELOPER_MANAGE))]


class Confirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirmed: Literal[True]
    current_password: SecretStr = Field(min_length=1, max_length=128)


async def confirm(
    body: Confirmation, user: User, session: SessionDep, settings: SettingsDep, request: Request
) -> User:
    account = await session.get(User, user.id, with_for_update=True)
    if account is None or not is_developer(account.role) or not account.is_active:
        raise api_error(404, "not_found")
    now = now_utc()
    if account.locked_until and account.locked_until > now:
        raise api_error(423, "account_locked")
    if not verify_password(body.current_password.get_secret_value(), account.password_hash):
        account.failed_login_count += 1
        if account.failed_login_count >= settings.lockout_threshold:
            account.failed_login_count = 0
            account.locked_until = now + timedelta(minutes=settings.lockout_minutes)
        record_event(
            session,
            "developer_reauth_failed",
            user=account,
            source=request.client.host if request.client else "",
        )
        await session.commit()
        raise api_error(400, "invalid_current_password")
    account.failed_login_count = 0
    account.locked_until = None
    return account


@router.get("/access", status_code=204)
async def access(_: Developer) -> Response:
    return Response(status_code=204)


@router.get("/system")
async def system(_: Developer, settings: SettingsDep) -> dict[str, Any]:
    if not settings.developer_socket:
        return {"available": False, "reason": "host_helper_unavailable"}
    return await host_client.call(settings, "GET", "/status")


@router.get("/versions")
async def versions(_: Developer, settings: SettingsDep) -> dict[str, Any]:
    return await host_client.call(settings, "GET", "/versions")


@router.get("/operations")
async def operations(_: Developer, settings: SettingsDep) -> dict[str, Any]:
    return await host_client.call(settings, "GET", "/jobs")


class Operation(Confirmation):
    action: Literal[
        "restart",
        "migrate",
        "deploy",
        "rollback",
        "restore",
        "confirm-stable",
        "resolve-failure",
        "delete-backup",
    ]
    service: Literal["backend", "frontend", "database", "nginx"] | None = None
    backup_id: str | None = Field(default=None, pattern=r"^[0-9a-f-]{36}$")
    source: Literal["local", "s3", "safety"] = "local"
    object_key: str | None = Field(default=None, max_length=300)
    version: str | None = Field(default=None, pattern=r"^[0-9a-f]{40}$")
    safety_id: str | None = Field(default=None, pattern=r"^[0-9a-f-]{36}$")


@router.post("/operations", status_code=202)
async def operation(
    body: Operation, user: Developer, session: SessionDep, settings: SettingsDep, request: Request
) -> dict[str, Any]:
    account = await confirm(body, user, session, settings, request)
    payload = body.model_dump(exclude={"current_password", "confirmed"}, exclude_none=True)
    payload["actor"] = account.username
    record_event(
        session,
        "developer_operation",
        user=account,
        source=request.client.host if request.client else "",
        details=payload,
    )
    await session.commit()
    return await host_client.call(settings, "POST", "/jobs", payload)


@router.get("/logs")
async def logs(
    _: Developer,
    settings: SettingsDep,
    service: Literal["backend", "frontend", "database", "nginx"] = "backend",
) -> dict[str, Any]:
    return await host_client.call(settings, "GET", f"/logs/{service}")


@router.get("/users")
async def users(_: Developer, session: SessionDep) -> list[dict[str, Any]]:
    counts = (
        select(RefreshSession.user_id, func.count().label("devices"))
        .where(RefreshSession.expires_at > now_utc())
        .group_by(RefreshSession.user_id)
        .subquery()
    )
    rows = (
        await session.execute(
            select(User, counts.c.devices)
            .outerjoin(counts, counts.c.user_id == User.id)
            .order_by(User.id)
        )
    ).all()
    return [
        {
            "id": user.id,
            "username": user.username,
            "display_name": user.display_name,
            "role": user.role,
            "is_active": user.is_active,
            "must_change_password": user.must_change_password,
            "devices": count or 0,
            "locked_until": user.locked_until.isoformat() if user.locked_until else None,
        }
        for user, count in rows
    ]


@router.get("/security-events")
async def security_events(
    _: Developer, session: SessionDep, offset: Annotated[int, Query(ge=0)] = 0
) -> dict[str, Any]:
    rows = list(
        await session.scalars(
            select(SecurityEvent).order_by(SecurityEvent.id.desc()).offset(offset).limit(51)
        )
    )
    return {
        "items": [
            {
                "id": row.id,
                "event_type": row.event_type,
                "username": row.username,
                "source": row.source,
                "created_at": row.created_at.isoformat(),
                "details": row.details,
            }
            for row in rows[:50]
        ],
        "next_offset": offset + 50 if len(rows) > 50 else None,
    }


@router.get("/deleted-products")
async def deleted_products(
    _: Developer, session: SessionDep, offset: Annotated[int, Query(ge=0)] = 0
) -> dict[str, Any]:
    rows = list(
        await session.scalars(
            select(Product)
            .where(Product.deleted_at.is_not(None))
            .order_by(Product.deleted_at.desc(), Product.id.desc())
            .offset(offset)
            .limit(51)
            .execution_options(include_deleted=True)
        )
    )
    return {
        "items": [
            {"id": row.id, "name": row.name, "deleted_at": row.deleted_at.isoformat()}
            for row in rows[:50]
            if row.deleted_at
        ],
        "next_offset": offset + 50 if len(rows) > 50 else None,
    }


@router.post("/deleted-products/{product_id}/restore")
async def restore_product(
    product_id: int,
    body: Confirmation,
    user: Developer,
    session: SessionDep,
    settings: SettingsDep,
    request: Request,
) -> dict[str, str]:
    import manage

    await confirm(body, user, session, settings, request)
    try:
        await manage.restore_product(session, product_id, actor_id=user.id)
    except manage.CommandError:
        raise api_error(409, "product_not_restorable") from None
    record_event(session, "product_recovered", user=user, details={"product_id": product_id})
    await session.commit()
    return {"status": "restored"}


@router.get("/system-outbox")
async def system_outbox(_: Developer, session: SessionDep) -> list[dict[str, Any]]:
    from app.api.bale_outbox import _row_out

    return [
        _row_out(row)
        for row in await session.scalars(
            select(BaleOutbox)
            .where(BaleOutbox.priority == 1)
            .order_by(BaleOutbox.created_at.desc())
            .limit(200)
        )
    ]


@router.get("/s3-backups")
async def s3_backups(
    _: Developer,
    session: SessionDep,
    settings: SettingsDep,
    cursor: Annotated[str | None, Query(max_length=4096)] = None,
) -> dict[str, Any]:
    from starlette.concurrency import run_in_threadpool

    from app.core.backup_policy import read_config
    from app.core.developer_backups import list_offsite

    config = await read_config(session, settings)
    if not config.s3_configured:
        return {"available": False, "reason": "s3_not_configured", "items": []}
    try:
        return {"available": True, **await run_in_threadpool(list_offsite, config, cursor)}
    except Exception:
        raise api_error(503, "s3_unavailable") from None


@router.get("/safety-backups")
async def safety_backups(_: Developer, settings: SettingsDep) -> list[dict[str, Any]]:
    from app.core.backup_restore import journals

    return [
        {
            key: value
            for key, value in row.items()
            if key
            in {
                "id",
                "kind",
                "created_at",
                "status",
                "stable",
                "resolved",
                "pruned",
                "safety_filename",
                "stage",
                "error_code",
            }
        }
        for row in journals(settings)
    ]
