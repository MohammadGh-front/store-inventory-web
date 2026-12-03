"""Admin settings (D54). Each feature adds its own settings here (D158); the guest
catalog is the first, Bale notifications the second (P7 Q&A batch).
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, StrictBool
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import SessionDep, SettingsDep, require
from app.core import bale
from app.core.accounts import record_event
from app.core.app_settings import CATALOG_ENABLED, get_flag, set_flag
from app.core.config import Settings
from app.core.policy import Action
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


async def _settings_out(session: AsyncSession, settings: Settings) -> dict[str, Any]:
    bale_config = await bale.read_config(session, settings)
    return {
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
