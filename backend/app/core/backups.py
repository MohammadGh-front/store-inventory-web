"""Durable backup scheduler/worker and retention, separate from request sessions.

The worker's pinned PostgreSQL lock serializes replicas and automatically releases
after a crash. Every transition commits before external work. Failures are codes,
never raw exceptions that may contain SQL credentials or S3 authorization headers.
"""

import asyncio
import logging
import shutil
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession

from app.core import backup_archive, backup_restore, backup_s3, bale, jalali
from app.core.app_settings import get_text, set_text
from app.core.backup_locks import PRODUCT_LOCK, REQUEST_LOCK, WORKER_LOCK, session_lock
from app.core.backup_policy import (
    BACKUP_RETRY_SECONDS,
    MANUAL_ATTEMPTS,
    MIN_FREE_FRACTION,
    S3_ALERT_ACTIVE,
    S3_ALERT_DELIVERED,
    S3_ALERT_START,
    S3_ATTEMPTS,
    S3_RECOVERY_DUE,
    S3_RETRY_SECONDS,
    SCHEDULED_ATTEMPTS,
    WRITE_DRAIN_SECONDS,
    BackupConfig,
    read_config,
)
from app.core.config import Settings
from app.core.crypto import decrypt, encrypt
from app.core.security import now_utc
from app.models import BackupRecord, BackupUpload, BaleOutbox

logger = logging.getLogger(__name__)
SCHEDULE_DAY = "backup_schedule_day"
S3_ALERT_TIME = "s3_failure_alert_time"
S3_RECOVERY_TIME = "s3_recovered_at"


def archive_path(settings: Settings, row: BackupRecord) -> Path:
    if not row.filename or Path(row.filename).name != row.filename:
        raise backup_archive.ArchiveError("invalid_backup_path")
    root = Path(settings.backup_dir).resolve()
    path = root / str(row.id) / row.filename
    if not path.resolve().is_relative_to(root) or path.parent.is_symlink() or path.is_symlink():
        raise backup_archive.ArchiveError("invalid_backup_path")
    return path


async def enqueue(
    session: AsyncSession,
    trigger: str,
    *,
    scheduled_day: str | None = None,
) -> BackupRecord:
    # Transaction-scoped lock serializes API requests with the scheduler. No
    # session lock can leak to the application's request connection pool.
    await session.execute(select(func.pg_advisory_xact_lock(REQUEST_LOCK)))
    active = await session.scalar(
        select(BackupRecord).where(BackupRecord.status.in_(("pending", "processing"))).limit(1)
    )
    if scheduled_day is not None:
        if await get_text(session, SCHEDULE_DAY) == scheduled_day:
            if active is not None:
                return active
            raise ValueError("already_scheduled")
        await set_text(session, SCHEDULE_DAY, scheduled_day)
    if active is not None:
        return active
    row = BackupRecord(trigger=trigger)
    session.add(row)
    await session.flush()
    return row


async def critical(session: AsyncSession, settings: Settings, event: str, message: str) -> bool:
    config = await bale.read_config(session, settings)
    if not (config["bale_enabled"] and config["bale_bot_token"] and config["bale_chat_id"]):
        return False
    session.add(
        BaleOutbox(
            event_type=event,
            payload={"text": f"{message}\n⏰ {jalali.now_text()}"},
            priority=1,
            status="pending",
        )
    )
    return True


async def _stage(session: AsyncSession, row: BackupRecord, stage: str) -> None:
    backend_pid = await session.scalar(select(func.pg_backend_pid()))
    if backend_pid != session.info.get("backup_pid"):
        raise backup_archive.ArchiveError("worker_connection_changed")
    row.stage = stage
    row.updated_at = now_utc()
    await session.commit()
    logger.info("Backup job=%s stage=%s attempt=%s", row.id, stage, row.attempts)


async def _fail(session: AsyncSession, settings: Settings, row: BackupRecord, code: str) -> None:
    maximum = SCHEDULED_ATTEMPTS if row.trigger == "scheduled" else MANUAL_ATTEMPTS
    retry = row.attempts < maximum
    row.status = "retry_wait" if retry else "failed"
    row.stage = row.status
    row.error_code = code
    row.updated_at = now_utc()
    row.next_attempt_at = now_utc() + timedelta(seconds=BACKUP_RETRY_SECONDS)
    if not retry or code == "disk_low":
        await critical(
            session,
            settings,
            "backup_failure",
            f"⚠️ خطای پشتیبان‌گیری\nشناسه: {row.id}\nدلیل: {code}",
        )
    await session.commit()
    logger.warning(
        "Backup job=%s status=%s attempt=%s code=%s", row.id, row.status, row.attempts, code
    )


async def _create(
    session: AsyncSession,
    connection: AsyncConnection,
    settings: Settings,
    row: BackupRecord,
    config: BackupConfig,
) -> None:
    row_id = row.id
    destination: Path | None = None
    row.status = "processing"
    row.attempts += 1
    row.error_code = None
    await _stage(session, row, "waiting_for_writes")
    # The committed processing state refuses new writes. Wait for writes that
    # already held the shared transaction lock, then snapshot DB and image files.
    deadline = asyncio.get_running_loop().time() + WRITE_DRAIN_SECONDS
    while not await session.scalar(select(func.pg_try_advisory_lock(PRODUCT_LOCK))):
        if asyncio.get_running_loop().time() >= deadline:
            await session.rollback()
            pending_row = await session.get(BackupRecord, row_id)
            if pending_row is not None:
                await _fail(session, settings, pending_row, "product_writes_busy")
            return
        await asyncio.sleep(0.1)
    try:
        try:
            _key = settings.backup_key
            root = Path(settings.backup_dir)
            backup_archive.private_directory(root)
            usage = shutil.disk_usage(root)
            if usage.free / usage.total < MIN_FREE_FRACTION:
                raise backup_archive.ArchiveError("disk_low")
            row.filename = f"backup_{now_utc():%Y-%m-%d_%H-%M-%S}.tar.gz.gpg"
            destination = archive_path(settings, row)
            backup_archive.private_directory(destination.parent)
            with TemporaryDirectory(prefix=".work-", dir=root) as temporary:
                work = Path(temporary)
                await _stage(session, row, "dumping_database")
                await asyncio.to_thread(backup_archive.dump_database, settings, work)
                await _stage(session, row, "packing_images")
                await asyncio.to_thread(backup_archive.pack, settings, work)
                await _stage(session, row, "encrypting")
                await asyncio.to_thread(backup_archive.encrypt_archive, settings, work, destination)
            row.size = destination.stat().st_size
            row.sha256 = await asyncio.to_thread(backup_archive.digest, destination)
            row.status = "succeeded"
            row.completed_at = now_utc()
            if config.s3_configured:
                session.add(
                    BackupUpload(
                        backup_id=row.id,
                        destination=encrypt(config.model_dump_json(), settings),
                        object_key=f"backups/{row.id}/{row.filename}",
                    )
                )
            await _stage(session, row, "complete")
            from app.core import backup_metadata

            try:
                await backup_metadata.save(session, settings, row)
                await session.commit()
            except Exception:
                await session.rollback()
                logger.warning("Backup catalog write failed job=%s", row_id)
        except Exception as error:
            # Only ArchiveError codes are safe; SDK/SQL/OSError text may leak secrets.
            code = str(error) if isinstance(error, backup_archive.ArchiveError) else "backup_failed"
            if destination is not None:
                destination.unlink(missing_ok=True)
            await session.rollback()
            recovered_row = await session.get(BackupRecord, row_id)
            if recovered_row is not None:
                await _fail(session, settings, recovered_row, code)
    finally:
        if session.in_transaction():
            await session.rollback()
        await connection.execute(select(func.pg_advisory_unlock(PRODUCT_LOCK)))
        await connection.commit()


async def _s3_failure_alert(session: AsyncSession, settings: Settings) -> None:
    await set_text(session, S3_RECOVERY_DUE, "false")
    last = await get_text(session, S3_ALERT_TIME)
    if last and now_utc() - datetime.fromisoformat(last) < timedelta(days=7):
        return
    started = now_utc()
    if await critical(
        session, settings, "s3_failure", "⚠️ آپلود بک‌آپ به S3 ناموفق بود. تنظیمات را بررسی کنید."
    ):
        if await get_text(session, S3_ALERT_ACTIVE) != "true":
            await set_text(session, S3_ALERT_START, started.isoformat())
            await set_text(session, S3_ALERT_DELIVERED, "false")
        await set_text(session, S3_ALERT_TIME, now_utc().isoformat())
        await set_text(session, S3_ALERT_ACTIVE, "true")


async def _finish_recovery_alert(session: AsyncSession, settings: Settings) -> None:
    if await get_text(session, S3_RECOVERY_DUE) != "true":
        return
    start = await get_text(session, S3_ALERT_START)
    statement = select(BaleOutbox).where(BaleOutbox.event_type == "s3_failure")
    if start:
        statement = statement.where(BaleOutbox.created_at >= datetime.fromisoformat(start))
    # Lock rows against the Bale worker's atomic pending->processing claim.
    # An alert that was only queued is not a delivered failure notification.
    failures = list(await session.scalars(statement.with_for_update()))
    if any(row.status == "processing" for row in failures):
        return  # let the in-flight delivery finish, then inspect its durable acknowledgement
    delivered = await get_text(session, S3_ALERT_DELIVERED) == "true"
    for failure in failures:
        if failure.status in {"pending", "failed"}:
            failure.status = "ignored"  # never deliver a stale failure/reminder after recovery
    if delivered and not await critical(
        session,
        settings,
        "s3_recovery",
        "✅ رفع مشکل S3\n"
        "آپلود بک‌آپ به فضای ابری (S3) پس از چند بار تلاش، "
        "با موفقیت انجام شد. اتصال برقرار است.",
    ):
        return  # keep one recovery due until Bale is configured again
    for key, value in (
        (S3_ALERT_ACTIVE, "false"),
        (S3_ALERT_TIME, ""),
        (S3_ALERT_START, ""),
        (S3_ALERT_DELIVERED, "false"),
        (S3_RECOVERY_DUE, "false"),
    ):
        await set_text(session, key, value)


async def _upload(session: AsyncSession, settings: Settings, row: BackupUpload) -> None:
    backup = await session.get(BackupRecord, row.backup_id)
    if backup is None or backup.status != "succeeded":
        row.status = "cancelled"
        await session.commit()
        return
    row.status = "processing"
    row.attempts += 1
    row.updated_at = now_utc()
    await session.commit()
    try:
        config = BackupConfig.model_validate_json(decrypt(row.destination, settings))
        await asyncio.to_thread(
            backup_s3.upload,
            config,
            archive_path(settings, backup),
            row.object_key,
            backup.sha256 or "",
        )
    except Exception:
        row.status = "failed" if row.attempts >= S3_ATTEMPTS else "pending"
        row.error_code = "s3_upload_failed"
        row.next_attempt_at = now_utc() + timedelta(seconds=S3_RETRY_SECONDS)
        if row.status == "failed":
            await _s3_failure_alert(session, settings)
    else:
        row.status = "sent"
        row.error_code = None
        await set_text(session, S3_RECOVERY_TIME, now_utc().isoformat())
        if await get_text(session, S3_ALERT_ACTIVE) == "true":
            await set_text(session, S3_RECOVERY_DUE, "true")
            await _finish_recovery_alert(session, settings)
    row.updated_at = now_utc()
    await session.commit()
    from app.core import backup_metadata

    await backup_metadata.save(session, settings, backup)
    await session.commit()
    logger.info("S3 job=%s status=%s attempt=%s", row.id, row.status, row.attempts)


async def prune(session: AsyncSession, settings: Settings, config: BackupConfig) -> None:
    cutoff = now_utc() - timedelta(days=config.retention_days)
    expired = list(
        await session.scalars(
            select(BackupRecord).where(
                BackupRecord.status == "succeeded",
                BackupRecord.completed_at < cutoff,
            )
        )
    )
    for row in expired:
        archive_path(settings, row).unlink(missing_ok=True)
        row.status = "expired"
        upload = await session.scalar(select(BackupUpload).where(BackupUpload.backup_id == row.id))
        if upload is not None:
            upload.status = "delete_pending"
        await session.commit()
    # Retry offsite deletion durably; keep the encrypted destination even if the
    # Admin changed credentials/bucket since this particular object was uploaded.
    for upload in await session.scalars(
        select(BackupUpload).where(BackupUpload.status == "delete_pending")
    ):
        try:
            destination = BackupConfig.model_validate_json(decrypt(upload.destination, settings))
            if (
                destination.s3_endpoint == config.s3_endpoint
                and destination.s3_bucket == config.s3_bucket
                and config.s3_access_key
                and config.s3_secret_key
            ):
                destination = destination.model_copy(
                    update={
                        "s3_access_key": config.s3_access_key,
                        "s3_secret_key": config.s3_secret_key,
                    }
                )
                upload.destination = encrypt(destination.model_dump_json(), settings)
            await asyncio.to_thread(backup_s3.delete, destination, upload.object_key)
        except Exception:
            upload.error_code = "s3_delete_failed"
        else:
            upload.status = "deleted"
            upload.error_code = None
        await session.commit()


async def run_tick(connection: AsyncConnection, settings: Settings) -> None:
    async with session_lock(connection, WORKER_LOCK) as locked:
        if not locked:
            return
        await asyncio.to_thread(backup_archive.cleanup_work, settings)
        from app.core import backup_metadata

        # Usually a no-op; repairs a completed archive whose SQL status was lost
        # to a crash or a database restore. Existing complete rows are not rehashed.
        await backup_metadata.recover(settings, connection)
        async with AsyncSession(bind=connection, expire_on_commit=False) as session:
            session.info["backup_pid"] = await session.scalar(select(func.pg_backend_pid()))
            config = await read_config(session, settings)
            # With the worker lock held, a processing job can only belong to a dead
            # worker. Account for the interrupted attempt before retrying it.
            for interrupted in await session.scalars(
                select(BackupRecord).where(BackupRecord.status == "processing")
            ):
                await _fail(session, settings, interrupted, "worker_interrupted")
            local = now_utc().astimezone(ZoneInfo(config.timezone))
            schedule_day = f"{config.timezone}|{local.date()}"
            if (
                settings.backup_available
                and local.strftime("%H:%M") >= config.time
                and await get_text(session, SCHEDULE_DAY) != schedule_day
            ):
                await enqueue(session, "scheduled", scheduled_day=schedule_day)
                await session.commit()
            due = await session.scalar(
                select(BackupRecord)
                .where(
                    BackupRecord.status.in_(("pending", "retry_wait")),
                    BackupRecord.next_attempt_at <= now_utc(),
                )
                .order_by(BackupRecord.created_at)
                .limit(1)
            )
            if due is not None:
                await _create(session, connection, settings, due, config)
            for stale in await session.scalars(
                select(BackupUpload).where(BackupUpload.status == "processing")
            ):
                stale.status = "failed" if stale.attempts >= S3_ATTEMPTS else "pending"
                stale.next_attempt_at = now_utc() + timedelta(seconds=S3_RETRY_SECONDS)
                if stale.status == "failed":
                    await _s3_failure_alert(session, settings)
            await session.commit()
            await prune(session, settings, config)
            uploads = list(
                await session.scalars(
                    select(BackupUpload)
                    .where(
                        BackupUpload.status == "pending",
                        BackupUpload.next_attempt_at <= now_utc(),
                    )
                    .order_by(BackupUpload.priority, BackupUpload.created_at)
                    .limit(10)
                )
            )
            for upload in uploads:
                await _upload(session, settings, upload)
            await _finish_recovery_alert(session, settings)
            await session.commit()
            recovered = await get_text(session, S3_RECOVERY_TIME)
            unresolved = select(BackupUpload.id).where(BackupUpload.status == "failed")
            if recovered:
                unresolved = unresolved.where(
                    BackupUpload.updated_at > datetime.fromisoformat(recovered)
                )
            if await session.scalar(unresolved.limit(1)):
                await _s3_failure_alert(session, settings)
                await session.commit()
            await asyncio.to_thread(backup_restore.prune_safety, settings)
