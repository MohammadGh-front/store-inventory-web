"""Atomic Staff operation budget, committed/rolled back with the product transaction."""

from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import api_error
from app.core.app_settings import get_flag, get_text
from app.core.config import Settings
from app.core.policy import Role
from app.core.security import now_utc
from app.models import StaffDailyUsage, StaffProductChangeEvent, User

_LOCK_NAMESPACE = 192023635
_TEHRAN = ZoneInfo("Asia/Tehran")
LOCKED = "staff_editing_locked"
LIMIT = "staff_daily_limit"


async def policy_lock(session: AsyncSession, *, exclusive: bool = False) -> None:
    function = func.pg_advisory_xact_lock if exclusive else func.pg_advisory_xact_lock_shared
    await session.execute(select(function(_LOCK_NAMESPACE, 0)))


async def daily_limit(session: AsyncSession, settings: Settings) -> int | None:
    value = await get_text(session, LIMIT)
    return None if value == "unlimited" else int(value or settings.staff_daily_product_change_limit)


async def _usage(session: AsyncSession, user_id: int) -> StaffDailyUsage:
    await session.execute(select(func.pg_advisory_xact_lock(_LOCK_NAMESPACE, user_id)))
    today = now_utc().astimezone(_TEHRAN).date()
    await session.execute(
        insert(StaffDailyUsage)
        .values(user_id=user_id, usage_date=today, change_count=0)
        .on_conflict_do_nothing()
    )
    usage = (
        await session.scalars(
            select(StaffDailyUsage).where(StaffDailyUsage.user_id == user_id).with_for_update()
        )
    ).one()
    if usage.usage_date != today:
        usage.usage_date = today
        usage.change_count = 0
    return usage


async def access(session: AsyncSession, user: User, settings: Settings) -> dict[str, object]:
    if user.role != Role.STAFF:
        return {"locked": False, "limit": None, "used": 0, "remaining": None}
    today = now_utc().astimezone(_TEHRAN).date()
    usage = await session.get(StaffDailyUsage, user.id)
    used = usage.change_count if usage and usage.usage_date == today else 0
    limit = await daily_limit(session, settings)
    return {
        "locked": await get_flag(session, LOCKED),
        "limit": limit,
        "used": used,
        "remaining": max(0, limit - used) if limit is not None else None,
        "usage_date": str(today),
    }


async def reset(session: AsyncSession, user_id: int) -> None:
    await policy_lock(session)
    (await _usage(session, user_id)).change_count = 0


async def claim_change(session: AsyncSession, user: User, settings: Settings, action: str) -> None:
    if user.role != Role.STAFF:
        return
    await policy_lock(session)
    usage = await _usage(session, user.id)
    if await get_flag(session, LOCKED):
        raise api_error(
            423, "staff_editing_locked", message="تغییر محصولات برای کارکنان توسط مدیر قفل شده است."
        )
    limit = await daily_limit(session, settings)
    if limit is not None and usage.change_count >= limit:
        digits = str(limit).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))
        raise api_error(
            403,
            "staff_daily_limit",
            limit=limit,
            message=(
                f"سقف {digits} تغییر روزانه شما تکمیل شده است. "
                "پس از ریست مدیر یا شروع روز بعد دوباره تلاش کنید."
            ),
        )
    usage.change_count += 1
    session.add(StaffProductChangeEvent(user_id=user.id, action=action, created_at=now_utc()))
