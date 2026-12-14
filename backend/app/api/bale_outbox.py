"""Admin view of the Bale notification outbox (README §9), reachable from the
drawer at `/bale-outbox`, gated by the same `settings:manage` action as Settings.
"""

from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy import select

from app.api.deps import SessionDep, api_error, require
from app.core.policy import Action
from app.models import BaleOutbox, User

router = APIRouter(prefix="/api/bale-outbox", tags=["bale-outbox"])

Manager = Annotated[User, Depends(require(Action.SETTINGS_MANAGE))]

_LIST_LIMIT = 200  # ponytail: newest 200, no paging; mirrors product history's limit


def _row_out(row: BaleOutbox) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "event_type": row.event_type,
        "text": row.payload.get("text", ""),
        "status": row.status,
        "retry_count": row.retry_count,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
    }


async def _get_row(session: SessionDep, outbox_id: str) -> BaleOutbox:
    try:
        parsed = UUID(outbox_id)
    except ValueError:
        raise api_error(status.HTTP_404_NOT_FOUND, "not_found") from None
    row = await session.get(BaleOutbox, parsed)
    if row is None or row.priority != 2:
        raise api_error(status.HTTP_404_NOT_FOUND, "not_found")
    return row


@router.get("")
async def list_outbox(_: Manager, session: SessionDep) -> list[dict[str, Any]]:
    """Newest first. README §9 says "view pending/failed messages"; every status is
    shown here, since `sent` and `ignored` rows are pruned on their own retention
    timers anyway and seeing them is only useful, never a problem.
    """
    statement = (
        select(BaleOutbox)
        .where(BaleOutbox.priority == 2)
        .order_by(BaleOutbox.created_at.desc())
        .limit(_LIST_LIMIT)
    )
    return [_row_out(row) for row in await session.scalars(statement)]


@router.post("/{outbox_id}/retry")
async def retry_outbox(outbox_id: str, _: Manager, session: SessionDep) -> dict[str, Any]:
    row = await _get_row(session, outbox_id)
    if row.status != "failed":
        raise api_error(status.HTTP_409_CONFLICT, "not_failed")
    row.retry_count = 0
    row.status = "pending"
    result = _row_out(row)
    await session.commit()
    return result


@router.delete("/{outbox_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_outbox(outbox_id: str, _: Manager, session: SessionDep) -> None:
    row = await _get_row(session, outbox_id)
    if row.status != "failed":
        raise api_error(status.HTTP_409_CONFLICT, "not_failed")
    await session.delete(row)
    await session.commit()
