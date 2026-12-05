"""Private local catalog survives restoring a database from an earlier point in time."""

import asyncio
import json
import logging
import shutil
from datetime import datetime
from pathlib import Path
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession

from app.core import backup_archive
from app.core.config import Settings
from app.core.security import now_utc
from app.models import BackupRecord, BackupUpload

logger = logging.getLogger(__name__)


def _serialize(row: BackupRecord | BackupUpload) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for column in row.__table__.columns:
        value = getattr(row, column.name)
        if isinstance(value, UUID):
            value = str(value)
        elif isinstance(value, datetime):
            value = value.isoformat()
        result[column.name] = value
    return result


def _deserialize(values: dict[str, Any]) -> dict[str, Any]:
    result = values.copy()
    for key in ("id", "backup_id"):
        if key in result:
            result[key] = UUID(result[key])
    for key in ("created_at", "updated_at", "completed_at", "next_attempt_at"):
        if result.get(key):
            result[key] = datetime.fromisoformat(result[key])
    return result


def _read_manifest(manifest: Path) -> dict[str, Any]:
    if manifest.is_symlink() or manifest.stat().st_size > 64 * 1024:
        raise backup_archive.ArchiveError("invalid_backup_metadata")
    data: dict[str, Any] = json.loads(manifest.read_text(encoding="utf-8"))
    return data


async def save(session: AsyncSession, settings: Settings, row: BackupRecord) -> None:
    from app.core.backup_restore import _write
    from app.core.backups import archive_path

    if row.status != "succeeded":
        return
    upload = await session.scalar(select(BackupUpload).where(BackupUpload.backup_id == row.id))
    payload = {"backup": _serialize(row), "upload": _serialize(upload) if upload else None}
    await asyncio.to_thread(_write, archive_path(settings, row).with_name("metadata.json"), payload)


async def recover(
    settings: Settings,
    connection: AsyncConnection,
    source: Path | None = None,
    *,
    force: bool = False,
) -> None:
    """Used under the exclusive worker/restore lock. No network calls or live restores."""
    from app.core.backups import archive_path

    async with AsyncSession(bind=connection, expire_on_commit=False) as session:
        manifests = await asyncio.to_thread(
            lambda: list(Path(settings.backup_dir).glob("*/metadata.json"))
        )
        for manifest in manifests:
            try:
                await _recover_manifest(session, settings, manifest, force=force)
            except Exception:
                await session.rollback()
                logger.warning("Local backup catalog entry could not be reconciled")
        # A downloaded archive brought to a fresh server has no sidecar. Its
        # snapshot contains its own single processing row; reconstruct that row
        # only after the actual GPG archive and restored SQL have been verified.
        if source is not None:
            restored_row = await session.scalar(
                select(BackupRecord).where(BackupRecord.status == "processing").limit(1)
            )
            if restored_row is not None and restored_row.filename is not None:
                target = archive_path(settings, restored_row)
                backup_archive.private_directory(target.parent)
                source_real = await asyncio.to_thread(source.resolve)
                target_real = await asyncio.to_thread(target.resolve)
                if source_real != target_real:
                    await asyncio.to_thread(shutil.copyfile, source, target)
                    target.chmod(0o600)
                restored_row.sha256 = await asyncio.to_thread(backup_archive.digest, target)
                restored_row.size = target.stat().st_size
                restored_row.status = "succeeded"
                restored_row.stage = "complete"
                restored_row.completed_at = now_utc()
                restored_row.updated_at = now_utc()
                restored_row.error_code = None
                await session.commit()
                await save(session, settings, restored_row)
        await session.commit()


async def _recover_manifest(
    session: AsyncSession, settings: Settings, manifest: Path, *, force: bool
) -> None:
    from app.core.backups import archive_path

    if manifest.parent.name == "restores":
        return
    data = await asyncio.to_thread(_read_manifest, manifest)
    backup = _deserialize(data["backup"])
    if str(backup["id"]) != manifest.parent.name or backup["status"] != "succeeded":
        raise backup_archive.ArchiveError("invalid_backup_metadata")
    row = BackupRecord(**backup)
    path = archive_path(settings, row)
    if not path.is_file():
        return  # a retained tombstone for a pruned local archive
    existing = await session.get(BackupRecord, row.id)
    if not force and (
        existing is not None and existing.status == "succeeded" and existing.sha256 == row.sha256
    ):
        return
    if await asyncio.to_thread(backup_archive.digest, path) != row.sha256:
        raise backup_archive.ArchiveError("backup_metadata_checksum_mismatch")
    await session.execute(
        insert(BackupRecord)
        .values(**backup)
        .on_conflict_do_update(
            index_elements=[BackupRecord.id],
            set_=backup,
        )
    )
    if data["upload"] is not None:
        upload = _deserialize(data["upload"])
        if upload["backup_id"] != row.id:
            raise backup_archive.ArchiveError("invalid_backup_metadata")
        await session.execute(
            insert(BackupUpload)
            .values(**upload)
            .on_conflict_do_update(
                index_elements=[BackupUpload.backup_id],
                set_=upload,
            )
        )
    await session.commit()
