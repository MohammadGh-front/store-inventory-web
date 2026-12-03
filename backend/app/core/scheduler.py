"""The one APScheduler instance for the whole app (D35): backups (P8) and the Bale
outbox (P7) both run as jobs here, inside the FastAPI process, no Redis or Celery.

Started and stopped from `app.main`'s lifespan. The scheduler itself always starts;
each job decides on its own whether there is anything to do (`bale.run_outbox_tick`
returns at once when Bale is not configured, per the P7 Q&A batch).
"""

import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.core import bale
from app.core.config import get_settings
from app.db.session import get_session_factory

logger = logging.getLogger(__name__)

_BALE_OUTBOX_SECONDS = 60  # D38


async def _bale_outbox_job() -> None:
    async with get_session_factory()() as session:
        try:
            await bale.run_outbox_tick(session, get_settings())
        except Exception:  # a transient DB or network failure must not crash the process
            logger.exception("Bale outbox tick failed")


def start_scheduler() -> AsyncIOScheduler:
    scheduler = AsyncIOScheduler()
    scheduler.add_job(
        _bale_outbox_job,
        "interval",
        seconds=_BALE_OUTBOX_SECONDS,
        id="bale_outbox",
        max_instances=1,  # the job's own advisory lock also guards this across replicas
    )
    scheduler.start()
    return scheduler
