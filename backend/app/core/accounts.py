"""Account and session operations shared by the auth API and the Developer CLI."""

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import delete, exists, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.security import hash_token, new_refresh_token, normalize_username, now_utc
from app.models import ProductHistory, RefreshSession, SecurityEvent, StaffProductChangeEvent, User


def record_event(
    session: AsyncSession,
    event_type: str,
    *,
    user: User | None = None,
    username: str = "",
    source: str = "",
    details: dict[str, Any] | None = None,
) -> None:
    session.add(
        SecurityEvent(
            event_type=event_type,
            details=details or {},
            user_id=user.id if user else None,
            username=(user.username if user else username)[:64],
            source=source[:64],
        )
    )


async def find_user(session: AsyncSession, username: str, *, lock: bool = False) -> User | None:
    statement = select(User).where(User.username_normalized == normalize_username(username))
    if lock:
        statement = statement.with_for_update()
    return (await session.scalars(statement)).one_or_none()


async def revoke_sessions(
    session: AsyncSession, user_id: int, *, keep: uuid.UUID | None = None
) -> None:
    statement = delete(RefreshSession).where(RefreshSession.user_id == user_id)
    if keep is not None:
        statement = statement.where(RefreshSession.id != keep)
    await session.execute(statement)


async def account_has_history(session: AsyncSession, user: User) -> bool:
    """Audit records survive account removal; users with owned history are retained."""
    return bool(
        await session.scalar(
            select(
                or_(
                    exists().where(ProductHistory.actor_id == user.id),
                    exists().where(
                        or_(
                            SecurityEvent.user_id == user.id,
                            SecurityEvent.username == user.username,
                        )
                    ),
                    exists().where(StaffProductChangeEvent.user_id == user.id),
                )
            )
        )
    )


async def start_session(
    session: AsyncSession, user: User, settings: Settings
) -> tuple[RefreshSession, str]:
    """Create a device session and return it with its raw refresh token.

    Only the token's hash is stored. Sessions beyond the per-user limit are dropped,
    oldest first (D116).
    """
    now = now_utc()
    await session.execute(
        delete(RefreshSession).where(
            RefreshSession.user_id == user.id, RefreshSession.expires_at <= now
        )
    )
    token = new_refresh_token()
    row = RefreshSession(
        user_id=user.id,
        token_hash=hash_token(token),
        created_at=now,
        last_used_at=now,
        expires_at=now + timedelta(days=settings.refresh_token_days),
    )
    session.add(row)
    await session.flush()
    surplus = (
        await session.scalars(
            select(RefreshSession.id)
            .where(RefreshSession.user_id == user.id)
            .order_by(RefreshSession.created_at.desc())
            .offset(settings.max_sessions_per_user)
        )
    ).all()
    if surplus:
        await session.execute(delete(RefreshSession).where(RefreshSession.id.in_(surplus)))
    return row, token
