"""Current database-backed field visibility; never trust a client's cached policy."""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.app_settings import get_flag
from app.core.policy import Role, hidden_fields

HIDE_PURCHASE = "hide_purchase_price_from_staff"


async def product_hidden(session: AsyncSession, role: Role) -> frozenset[str]:
    hidden = hidden_fields(role)
    if role == Role.STAFF and await get_flag(session, HIDE_PURCHASE):
        hidden |= {"purchase_price", "purchase_price_date"}
    return hidden
