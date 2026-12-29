"""Admin settings (D54). Each feature adds its own settings here (D158); the guest
catalog is the first, Bale notifications the second (P7 Q&A batch).
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import SessionDep, SettingsDep, api_error, require
from app.core import bale, staff_limits
from app.core.accounts import record_event
from app.core.app_settings import CATALOG_ENABLED, get_flag, set_flag, set_text
from app.core.catalog_contacts import KEY as CONTACTS_KEY
from app.core.catalog_contacts import Contacts, read_contacts
from app.core.config import Settings
from app.core.policy import Action
from app.core.product_access import HIDE_PURCHASE
from app.models import User

router = APIRouter(prefix="/api/settings", tags=["settings"])

Manager = Annotated[User, Depends(require(Action.SETTINGS_MANAGE))]

# Stands in for a saved bot token on GET, and on PATCH means "keep the saved token"
# (D179, owner-required fix): the real value never reaches the browser.
_MASKED_TOKEN = "********"


class SettingsUpdate(BaseModel):
    """Only the fields a request actually sends are changed (each section saves on its own)."""

    model_config = ConfigDict(extra="forbid")

    catalog_enabled: StrictBool | None = None
    bale_enabled: StrictBool | None = None
    bale_bot_token: str | None = None
    bale_chat_id: str | None = None
    hide_purchase_price_from_staff: StrictBool | None = None
    staff_editing_locked: StrictBool | None = None
    staff_daily_limit: StrictInt | None = Field(default=None, ge=1, le=1000000)
    catalog_contacts: Contacts | None = None


async def _settings_out(session: AsyncSession, settings: Settings) -> dict[str, Any]:
    bale_config = await bale.read_config(session, settings)
    return {
        "hide_purchase_price_from_staff": await get_flag(session, HIDE_PURCHASE),
        "staff_editing_locked": await get_flag(session, staff_limits.LOCKED),
        "staff_daily_limit": await staff_limits.daily_limit(session, settings),
        "catalog_contacts": await read_contacts(session),
        "catalog_enabled": await get_flag(session, CATALOG_ENABLED),
        # The address inside the QR code. Null until the Developer sets PUBLIC_APP_URL (D169).
        "catalog_url": f"{settings.public_app_url}/catalog" if settings.public_app_url else None,
        "bale_enabled": bale_config["bale_enabled"],
        "bale_bot_token": _MASKED_TOKEN if bale_config["bale_bot_token"] else "",
        "bale_chat_id": bale_config["bale_chat_id"],
    }


@router.get("")
async def read_settings(_: Manager, session: SessionDep, settings: SettingsDep) -> dict[str, Any]:
    return await _settings_out(session, settings)


@router.patch("")
async def update_settings(
    body: SettingsUpdate,
    request: Request,
    user: Manager,
    session: SessionDep,
    settings: SettingsDep,
) -> dict[str, Any]:
    sent = body.model_fields_set
    if sent & {"staff_editing_locked", "staff_daily_limit", HIDE_PURCHASE}:
        await staff_limits.policy_lock(session, exclusive=True)
        for key in (staff_limits.LOCKED, HIDE_PURCHASE):
            value = getattr(body, key)
            if key in sent and value is not None and value != await get_flag(session, key):
                await set_flag(session, key, value)
                record_event(
                    session,
                    "staff_policy_changed",
                    user=user,
                    source=request.client.host if request.client else "",
                    details={"field": key, "value": value},
                )
        if "staff_daily_limit" in sent:
            before = await staff_limits.daily_limit(session, settings)
            if before != body.staff_daily_limit:
                await set_text(
                    session,
                    staff_limits.LIMIT,
                    str(body.staff_daily_limit)
                    if body.staff_daily_limit is not None
                    else "unlimited",
                )
                record_event(
                    session,
                    "staff_limit_changed",
                    user=user,
                    source=request.client.host if request.client else "",
                    details={"before": before, "after": body.staff_daily_limit},
                )
    if "catalog_contacts" in sent and body.catalog_contacts is not None:
        await set_text(session, CONTACTS_KEY, body.catalog_contacts.model_dump_json())
        record_event(
            session,
            "catalog_contacts_changed",
            user=user,
            source=request.client.host if request.client else "",
        )
    catalog_enabled = body.catalog_enabled
    if (
        "catalog_enabled" in sent
        and catalog_enabled is not None
        and catalog_enabled != await get_flag(session, CATALOG_ENABLED)
    ):
        await set_flag(session, CATALOG_ENABLED, catalog_enabled)
        # Opening prices to the public is worth a line in the Developer's security log.
        record_event(
            session,
            "catalog_enabled" if catalog_enabled else "catalog_disabled",
            user=user,
            source=request.client.host if request.client else "",
        )
    if sent & {"bale_enabled", "bale_bot_token", "bale_chat_id"}:
        config = await bale.read_config(session, settings)  # the real, decrypted token
        enabled = body.bale_enabled if "bale_enabled" in sent else config["bale_enabled"]
        sent_token = body.bale_bot_token
        # The placeholder means "unchanged"; anything else, including "", is a real value.
        token = (
            config["bale_bot_token"]
            if "bale_bot_token" not in sent or sent_token == _MASKED_TOKEN
            else sent_token
        )
        chat_id = body.bale_chat_id if "bale_chat_id" in sent else config["bale_chat_id"]
        await bale.save_config(
            session, settings, enabled=bool(enabled), token=token or "", chat_id=chat_id or ""
        )
        if config["bale_enabled"] and not enabled:
            await bale.mark_unconfigured_as_ignored(session)  # D75
    result = await _settings_out(session, settings)
    await session.commit()
    return result


@router.get("/staff")
async def staff_counters(_: Manager, session: SessionDep, settings: SettingsDep) -> dict[str, Any]:
    staff = (
        await session.scalars(
            select(User).where(User.role == "staff", User.is_active.is_(True)).order_by(User.id)
        )
    ).all()
    return {
        "items": [
            {
                "id": user.id,
                "display_name": user.display_name,
                **await staff_limits.access(session, user, settings),
            }
            for user in staff
        ]
    }


@router.post("/staff/{user_id}/reset")
async def reset_staff_counter(
    user_id: int, request: Request, user: Manager, session: SessionDep, settings: SettingsDep
) -> dict[str, Any]:
    target = await session.get(User, user_id)
    if not target or target.role != "staff" or not target.is_active:
        raise api_error(404, "staff_not_found")
    await staff_limits.reset(session, user_id)
    record_event(
        session,
        "staff_counter_reset",
        user=user,
        source=request.client.host if request.client else "",
        details={"target_id": user_id},
    )
    await session.flush()
    result = await staff_limits.access(session, target, settings)
    await session.commit()
    return result
