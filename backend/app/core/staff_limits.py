"""Atomic Staff operation budget, committed/rolled back with the product transaction."""

from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import api_error
from app.core.config import Settings
from app.core.policy import Role
from app.core.security import now_utc
from app.models import StaffProductChangeEvent, User

_LOCK_NAMESPACE = 192023635
_TEHRAN = ZoneInfo("Asia/Tehran")


async def claim_change(session: AsyncSession, user: User, settings: Settings, action: str) -> None:
    if user.role != Role.STAFF:
        return
    # Serialize before counting or taking a product row lock; release at transaction end.
    await session.execute(select(func.pg_advisory_xact_lock(_LOCK_NAMESPACE, user.id)))
    now = now_utc()  # after waiting, including a wait crossing Tehran midnight
    day = datetime.combine(now.astimezone(_TEHRAN).date(), time.min, tzinfo=_TEHRAN)
    used = await session.scalar(
        select(func.count())
        .select_from(StaffProductChangeEvent)
        .where(
            StaffProductChangeEvent.user_id == user.id,
            StaffProductChangeEvent.created_at >= day,
            StaffProductChangeEvent.created_at < day + timedelta(days=1),
        )
    )
    limit = settings.staff_daily_product_change_limit
    if used is not None and used >= limit:
        digits = str(limit).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))
        raise api_error(
            429,
            "staff_daily_limit",
            limit=limit,
            message=(
                f"سقف {digits} تغییر روزانه محصولات برای کاربران عادی تکمیل شده است. "
                "فردا دوباره تلاش کنید."
            ),
        )
    session.add(StaffProductChangeEvent(user_id=user.id, action=action, created_at=now))
