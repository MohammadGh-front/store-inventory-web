"""Developer deletion and offsite staging, using the existing encrypted pipeline."""

import asyncio
import re
import shutil
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import api_error
from app.core import backup_archive, backup_restore, backup_s3, backups
from app.core.accounts import record_event
from app.core.backup_locks import WORKER_LOCK, session_lock
from app.core.backup_policy import BackupConfig, read_config
from app.core.config import Settings
from app.core.crypto import decrypt
from app.db.session import get_engine
from app.models import BackupRecord, BackupUpload, User

OBJECT_KEY = re.compile(r"^backups/[0-9a-f-]{36}/backup_[0-9_-]+\.tar\.gz\.gpg$")


async def delete_backup(settings: Settings, backup_id: UUID, actor: User) -> dict[str, Any]:
    # A pinned connection keeps the advisory lock across commits and S3 requests.
    async with (
        get_engine().connect() as connection,
        session_lock(connection, WORKER_LOCK) as locked,
    ):
        if not locked:
            raise api_error(409, "backup_busy")
        async with AsyncSession(bind=connection, expire_on_commit=False) as session:
            row = await session.get(BackupRecord, backup_id)
            upload = await session.scalar(
                select(BackupUpload).where(BackupUpload.backup_id == backup_id)
            )
            if row is None:
                # Safety archives are deliberately not accepted as ordinary backup IDs.
                raise api_error(404, "backup_not_found")
            if row.status in {"pending", "processing", "retry_wait"} or (
                upload and upload.status in {"pending", "processing"}
            ):
                raise api_error(409, "backup_busy")
            result: dict[str, Any] = {
                "backup_id": str(row.id),
                "filename": row.filename,
                "local": "deleted",
                "s3": "not_present",
            }
            try:
                if row.filename:
                    backups.archive_path(settings, row).unlink(missing_ok=True)
            except OSError:
                result["local"] = "failed"
                record_event(session, "backup_delete_failed", user=actor, details=result)
                await session.commit()
                return result
            row.status = "deleted"
            row.stage = "deleted"
            if upload and upload.status != "deleted":
                # Commit a durable delete request BEFORE touching the external object.
                upload.status = "delete_pending"
                result["s3"] = "pending"
            record_event(session, "backup_delete_requested", user=actor, details=result.copy())
            await session.commit()
            if upload and upload.status == "delete_pending":
                try:
                    destination = BackupConfig.model_validate_json(
                        decrypt(upload.destination, settings)
                    )
                    current = await read_config(session, settings)
                    if (destination.s3_endpoint, destination.s3_bucket) == (
                        current.s3_endpoint,
                        current.s3_bucket,
                    ) and current.s3_configured:
                        destination = current
                    await asyncio.to_thread(backup_s3.delete, destination, upload.object_key)
                except Exception:
                    upload.error_code = "s3_delete_failed"
                    result["s3"] = "failed_retry_pending"
                else:
                    upload.status = "deleted"
                    upload.error_code = None
                    result["s3"] = "deleted"
            record_event(session, "backup_delete_result", user=actor, details=result)
            await session.commit()
            return result


def list_offsite(config: BackupConfig, cursor: str | None = None) -> dict[str, Any]:
    if not config.s3_configured:
        raise ValueError("s3_not_configured")
    with closing(backup_s3.client(config)) as connection:
        args: dict[str, Any] = {"Bucket": config.s3_bucket, "Prefix": "backups/", "MaxKeys": 100}
        if cursor:
            args["ContinuationToken"] = cursor
        data = connection.list_objects_v2(**args)
    return {
        "items": [
            {
                "object_key": item["Key"],
                "size": item["Size"],
                "modified_at": item["LastModified"].isoformat(),
            }
            for item in data.get("Contents", [])
            if OBJECT_KEY.fullmatch(item["Key"])
        ],
        "next_cursor": data.get("NextContinuationToken"),
    }


def download_offsite(config: BackupConfig, settings: Settings, key: str, target: Path) -> None:
    if not config.s3_configured or not OBJECT_KEY.fullmatch(key):
        raise ValueError("invalid_s3_source")
    with closing(backup_s3.client(config)) as connection:
        metadata = connection.head_object(Bucket=config.s3_bucket, Key=key)
        size = metadata["ContentLength"]
        checksum = metadata.get("Metadata", {}).get("sha256", "")
        usage = shutil.disk_usage(settings.backup_dir)
        if (
            size <= 0
            or size > settings.backup_max_unpacked_bytes
            or usage.free - size < max(usage.total * 0.1, size * 2)
        ):
            raise backup_archive.ArchiveError("disk_low")
        if not re.fullmatch(r"[0-9a-f]{64}", checksum):
            raise backup_archive.ArchiveError("s3_checksum_missing")
        count = 0
        try:
            response = connection.get_object(Bucket=config.s3_bucket, Key=key)
            with closing(response["Body"]) as source, target.open("xb") as stream:
                target.chmod(0o600)
                while chunk := source.read(1024 * 1024):
                    count += len(chunk)
                    if count > size:
                        raise backup_archive.ArchiveError("s3_size_mismatch")
                    stream.write(chunk)
            if count != size or backup_archive.digest(target) != checksum:
                raise backup_archive.ArchiveError("s3_checksum_mismatch")
        except Exception:
            target.unlink(missing_ok=True)
            raise


async def stage_restore(settings: Settings, source: str, identifier: str) -> Path:
    """Produce a private, independently verified snapshot before stopping the API."""
    root = Path(settings.backup_dir) / "staging"
    backup_archive.private_directory(root)
    target = root / f"{uuid4()}.gpg"
    try:
        async with AsyncSession(get_engine(), expire_on_commit=False) as session:
            if source == "s3":
                config = await read_config(session, settings)
                await asyncio.to_thread(download_offsite, config, settings, identifier, target)
            else:
                if source == "safety":
                    entries = {row["id"]: row for row in backup_restore.journals(settings)}
                    original = backup_restore.safety_path(settings, entries[str(UUID(identifier))])
                elif source == "local":
                    row = await session.get(BackupRecord, UUID(identifier))
                    if row is None or row.status != "succeeded":
                        raise ValueError("backup_not_available")
                    original = backups.archive_path(settings, row)
                else:
                    raise ValueError("invalid_restore_source")
                usage = shutil.disk_usage(settings.backup_dir)
                if usage.free - original.stat().st_size < usage.total * 0.1:
                    raise backup_archive.ArchiveError("disk_low")
                await asyncio.to_thread(shutil.copyfile, original, target)
                target.chmod(0o600)
        with TemporaryDirectory(prefix=".verify-", dir=settings.backup_dir) as work:
            await asyncio.to_thread(backup_archive.unpack, settings, target, Path(work))
        return target
    except Exception:
        target.unlink(missing_ok=True)
        raise
