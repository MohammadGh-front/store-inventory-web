"""The one APScheduler instance for the whole app (D35): backups (P8) and the Bale
outbox (P7) both run as jobs here, inside the FastAPI process, no Redis or Celery.

Started and stopped from `app.main`'s lifespan. The scheduler itself always starts;
each job decides on its own whether there is anything to do (`bale.run_outbox_tick`
returns at once when Bale is not configured, per the P7 Q&A batch).
"""

import asyncio
import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.core import backups, bale
from app.core.config import get_settings
from app.core.security import now_utc

logger = logging.getLogger(__name__)

_BALE_OUTBOX_SECONDS = 60  # D38
_active: set[asyncio.Task[None]] = set()
_scheduler: AsyncIOScheduler | None = None


async def _bale_outbox_job() -> None:
    await _tracked("bale")


async def _backup_job() -> None:
    await _tracked("backup")


async def _run(kind: str) -> None:
    settings = get_settings()
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    try:
        async with engine.connect() as connection:
            if kind == "backup":
                await backups.run_tick(connection, settings)
            else:
                async with AsyncSession(bind=connection, expire_on_commit=False) as session:
                    await bale.run_outbox_tick(session, settings)
    except Exception:
        # DB/SDK errors can embed passwords or tokens. Retry at the next tick.
        logger.warning("Scheduled job failed kind=%s", kind)
    finally:
        await engine.dispose()


async def _tracked(kind: str) -> None:
    task = asyncio.create_task(_run(kind))
    _active.add(task)
    try:
        await asyncio.shield(task)
    except asyncio.CancelledError:
        await task
    finally:
        _active.discard(task)


async def finish_jobs() -> None:
    if _active:
        await asyncio.gather(*list(_active), return_exceptions=True)


def wake_backups() -> None:
    if _scheduler is not None and _scheduler.running:
        _scheduler.modify_job("backups", next_run_time=now_utc())


def start_scheduler() -> AsyncIOScheduler:
    global _scheduler
    scheduler = AsyncIOScheduler()
    scheduler.add_job(
        _bale_outbox_job,
        "interval",
        seconds=_BALE_OUTBOX_SECONDS,
        id="bale_outbox",
        max_instances=1,  # the job's own advisory lock also guards this across replicas
    )
    scheduler.add_job(_backup_job, "interval", seconds=60, id="backups", max_instances=1)
    scheduler.start()
    _scheduler = scheduler
    return scheduler
