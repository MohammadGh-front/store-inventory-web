"""PostgreSQL locks shared by API, backup workers and the stopped-API restore CLI.

Session locks always use a pinned AsyncConnection, never an AsyncSession that may
release its physical connection on commit. This is essential with pooled clients.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import Settings

WORKER_LOCK = 0x53544201
PRODUCT_LOCK = 0x53544202
API_LOCK = 0x53544203
REQUEST_LOCK = 0x53544204


class BackupBusyError(Exception):
    pass


@asynccontextmanager
async def session_lock(
    connection: AsyncConnection,
    key: int,
    *,
    shared: bool = False,
) -> AsyncIterator[bool]:
    acquire = func.pg_try_advisory_lock_shared if shared else func.pg_try_advisory_lock
    release = func.pg_advisory_unlock_shared if shared else func.pg_advisory_unlock
    locked = bool(await connection.scalar(select(acquire(key))))
    # Finish the lock query's implicit transaction. Otherwise a bound ORM
    # session joins that outer transaction and its commits never become durable.
    # The session-level advisory lock survives the commit on this pinned socket.
    await connection.commit()
    try:
        yield locked
    finally:
        # A failed statement must not prevent releasing a session-level lock.
        if connection.in_transaction():
            await connection.rollback()
        if locked:
            await connection.execute(select(release(key)))
            await connection.commit()


async def guard_product_write(session: AsyncSession) -> None:
    from app.models import BackupRecord

    active = await session.scalar(
        select(BackupRecord.id).where(BackupRecord.status == "processing").limit(1)
    )
    locked = await session.scalar(select(func.pg_try_advisory_xact_lock_shared(PRODUCT_LOCK)))
    if active or not locked:
        raise BackupBusyError("backup_in_progress")


@asynccontextmanager
async def image_mutation(settings: Settings) -> AsyncIterator[None]:
    # Image replacement removes the old file *after* the product commit. Hold a
    # separate pinned shared lock through that filesystem cleanup, not just the
    # transaction lock used by normal product fields.
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    try:
        async with (
            engine.connect() as connection,
            session_lock(connection, PRODUCT_LOCK, shared=True) as locked,
        ):
            if not locked:
                raise BackupBusyError("backup_in_progress")
            yield
    finally:
        await engine.dispose()
