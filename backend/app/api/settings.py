"""Admin settings (D54). Each feature adds its own settings here (D158); the guest
catalog is the first.
"""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, StrictBool
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import SessionDep, SettingsDep, require
from app.core.accounts import record_event
from app.core.app_settings import CATALOG_ENABLED, get_flag, set_flag
from app.core.config import Settings
from app.core.policy import Action
from app.models import User

router = APIRouter(prefix="/api/settings", tags=["settings"])

Manager = Annotated[User, Depends(require(Action.SETTINGS_MANAGE))]


class SettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    catalog_enabled: StrictBool


async def _settings_out(session: AsyncSession, settings: Settings) -> dict[str, Any]:
    return {
        "catalog_enabled": await get_flag(session, CATALOG_ENABLED),
        # The address inside the QR code. Null until the Developer sets PUBLIC_APP_URL (D169).
        "catalog_url": f"{settings.public_app_url}/catalog" if settings.public_app_url else None,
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
    if body.catalog_enabled != await get_flag(session, CATALOG_ENABLED):
        await set_flag(session, CATALOG_ENABLED, body.catalog_enabled)
        # Opening prices to the public is worth a line in the Developer's security log.
        record_event(
            session,
            "catalog_enabled" if body.catalog_enabled else "catalog_disabled",
            user=user,
            source=request.client.host if request.client else "",
        )
    result = await _settings_out(session, settings)
    await session.commit()
    return result
