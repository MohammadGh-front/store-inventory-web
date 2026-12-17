"""Role-filtered inventory activity; no operational or backup information."""

from datetime import datetime, time, timedelta
from typing import Annotated, Any
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy import func, or_, select

from app.api.deps import SessionDep, require
from app.core.policy import Action, Role, can, hidden_fields
from app.core.security import now_utc
from app.models import BaleOutbox, Product, ProductHistory, User

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])
Reader = Annotated[User, Depends(require(Action.PRODUCT_READ))]


@router.get("")
async def dashboard(user: Reader, session: SessionDep) -> dict[str, Any]:
    role = Role(user.role)
    visible = or_(ProductHistory.field.is_(None), ProductHistory.field.not_in(hidden_fields(role)))
    day = datetime.combine(
        now_utc().astimezone(ZoneInfo("Asia/Tehran")).date(),
        time.min,
        tzinfo=ZoneInfo("Asia/Tehran"),
    )
    changes = (
        select(
            ProductHistory.product_id,
            ProductHistory.actor_id,
            ProductHistory.created_at,
            ProductHistory.action,
        )
        .where(
            visible,
            ProductHistory.created_at >= day,
            ProductHistory.created_at < day + timedelta(days=1),
        )
        .distinct()
        .subquery()
    )
    result: dict[str, Any] = {
        "total_products": await session.scalar(select(func.count()).select_from(Product)),
        "changes_today": await session.scalar(select(func.count()).select_from(changes)),
    }
    if can(role, Action.INCOMPLETE_PRODUCTS):
        result["incomplete_products"] = await session.scalar(
            select(func.count())
            .select_from(Product)
            .where(
                or_(
                    Product.code.is_(None),
                    Product.supplier.is_(None),
                    func.trim(Product.supplier) == "",
                )
            )
        )
    if can(role, Action.SETTINGS_MANAGE):
        counts = await session.execute(
            select(BaleOutbox.status, func.count())
            .where(BaleOutbox.priority == 2)
            .group_by(BaleOutbox.status)
        )
        result["bale_outbox"] = dict(counts.all())
    rows = (
        await session.execute(
            select(ProductHistory, Product.name, User.display_name)
            .join(Product, Product.id == ProductHistory.product_id)
            .outerjoin(User, User.id == ProductHistory.actor_id)
            .where(visible)
            .order_by(ProductHistory.created_at.desc(), ProductHistory.id.desc())
            .limit(20)
            .execution_options(include_deleted=True)
        )
    ).all()
    # Values are intentionally omitted; hidden-field rows never enter the response.
    result["recent_changes"] = [
        {
            "id": row.id,
            "product_id": row.product_id,
            "product_name": name,
            "actor": actor,
            "action": row.action,
            "field": row.field,
            "created_at": row.created_at.isoformat(),
        }
        for row, name, actor in rows
    ]
    return result
