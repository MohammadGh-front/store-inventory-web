"""Admin operational settings kept in the database (D54), one row per setting.

A missing row means the default, so a fresh install needs no seed data.
"""

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AppSetting

CATALOG_ENABLED = "catalog_enabled"  # off until the Admin switches it on (D163)


async def get_flag(session: AsyncSession, key: str) -> bool:
    return await session.scalar(select(AppSetting.value).where(AppSetting.key == key)) == "true"


async def set_flag(session: AsyncSession, key: str, value: bool) -> None:
    await set_text(session, key, "true" if value else "false")


async def get_text(session: AsyncSession, key: str) -> str:
    """A plain stored value, or `""` when the row is missing (never saved yet)."""
    return await session.scalar(select(AppSetting.value).where(AppSetting.key == key)) or ""


async def set_text(session: AsyncSession, key: str, value: str) -> None:
    await session.execute(
        insert(AppSetting)
        .values(key=key, value=value)
        .on_conflict_do_update(index_elements=[AppSetting.key], set_={"value": value})
    )
