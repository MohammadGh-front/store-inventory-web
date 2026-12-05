"""Restore safety journal outside PostgreSQL: restoring an old DB cannot erase it."""

import asyncio
import json
import os
import shutil
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any
from uuid import UUID, uuid4

import portalocker
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncConnection, create_async_engine
from sqlalchemy.pool import NullPool

from app.core import backup_archive
from app.core.backup_locks import API_LOCK, WORKER_LOCK, session_lock
from app.core.backup_policy import MIN_FREE_FRACTION, SAFETY_DAYS
from app.core.config import Settings
from app.core.security import now_utc
from app.models import Product


@contextmanager
def filesystem_presence(settings: Settings, *, shared: bool) -> Iterator[None]:
    # This independent kernel lock survives a lost PostgreSQL connection. All
    # replicas and restore containers must mount the same BACKUP_HOST_DIR.
    root = Path(settings.backup_dir)
    backup_archive.private_directory(root)
    lock_path = root / ".api-presence.lock"
    if lock_path.is_symlink():
        raise backup_archive.ArchiveError("unsafe_presence_lock")
    with lock_path.open("a+b") as handle:
        flags = portalocker.LOCK_SH if shared else portalocker.LOCK_EX
        try:
            portalocker.lock(handle, flags | portalocker.LOCK_NB)
        except portalocker.exceptions.LockException:
            raise backup_archive.ArchiveError("api_must_be_stopped") from None
        try:
            yield
        finally:
            portalocker.unlock(handle)


def _journal_dir(settings: Settings) -> Path:
    root = Path(settings.backup_dir) / "restores"
    backup_archive.private_directory(root)
    return root


def journal_path(settings: Settings, restore_id: str) -> Path:
    return _journal_dir(settings) / f"{UUID(restore_id)}.json"


def safety_path(settings: Settings, record: dict[str, Any]) -> Path:
    filename = record["safety_filename"]
    raw_directory = _journal_dir(settings) / str(UUID(record["id"]))
    directory = raw_directory.resolve()
    if (
        not isinstance(filename, str)
        or Path(filename).name != filename
        or raw_directory.is_symlink()
    ):
        raise backup_archive.ArchiveError("invalid_safety_path")
    target = directory / filename
    if target.is_symlink() or not target.resolve().is_relative_to(_journal_dir(settings).resolve()):
        raise backup_archive.ArchiveError("invalid_safety_path")
    return target


def _write(path: Path, data: dict[str, Any]) -> None:
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    temporary.chmod(0o600)
    with temporary.open("rb") as stream:
        os.fsync(stream.fileno())
    temporary.replace(path)


def journals(settings: Settings) -> list[dict[str, Any]]:
    directory = Path(settings.backup_dir) / "restores"
    if not directory.exists():
        return []
    return [json.loads(p.read_text(encoding="utf-8")) for p in directory.glob("*.json")]


def assert_can_start(settings: Settings) -> None:
    if any(
        row["status"] in {"running", "failed"} and not row.get("resolved")
        for row in journals(settings)
    ):
        raise RuntimeError("Restore requires Developer recovery; API remains stopped")


@asynccontextmanager
async def api_presence(connection: AsyncConnection, settings: Settings) -> AsyncIterator[None]:
    with filesystem_presence(settings, shared=True):
        async with session_lock(connection, API_LOCK, shared=True) as locked:
            if not locked:
                raise RuntimeError("Restore in progress; API remains stopped")
            assert_can_start(settings)
            yield


async def verify(connection: AsyncConnection, settings: Settings) -> None:
    await connection.execute(text("SELECT 1"))
    images = await connection.scalars(select(Product.image).where(Product.image.is_not(None)))
    for name in images:
        if name is None or backup_archive.IMAGE_NAME.fullmatch(name) is None:
            raise backup_archive.ArchiveError("invalid_restored_image")
        path = Path(settings.media_dir) / name
        if path.is_symlink() or not path.is_file():
            raise backup_archive.ArchiveError("restored_image_missing")
    await connection.commit()


async def restore(settings: Settings, source: Path) -> dict[str, Any]:
    with filesystem_presence(settings, shared=False):
        return await _restore(settings, source)


async def _restore(settings: Settings, source: Path) -> dict[str, Any]:
    """Never called through HTTP. Both DB and media must belong to this isolated target."""
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    try:
        async with engine.connect() as connection, session_lock(connection, API_LOCK) as stopped:
            if not stopped:
                raise backup_archive.ArchiveError("api_must_be_stopped")
            async with session_lock(connection, WORKER_LOCK) as worker_stopped:
                if not worker_stopped:
                    raise backup_archive.ArchiveError("backup_worker_running")
                await asyncio.to_thread(backup_archive.cleanup_work, settings)
                restore_id = str(uuid4())
                path = journal_path(settings, restore_id)
                created = now_utc()
                record: dict[str, Any] = {
                    "id": restore_id,
                    "created_at": created.isoformat(),
                    "status": "running",
                    "stable": False,
                    "resolved": False,
                    "safety_filename": f"pre-restore_{created:%Y-%m-%d_%H-%M-%S}.tar.gz.gpg",
                    "error_code": None,
                    "stage": "safety_backup",
                }
                safety = safety_path(settings, record)
                _write(path, record)
                try:
                    _key = settings.backup_key
                    usage = shutil.disk_usage(settings.backup_dir)
                    if usage.free / usage.total < MIN_FREE_FRACTION:
                        raise backup_archive.ArchiveError("disk_low")
                    record["safety_sha256"] = await asyncio.to_thread(
                        backup_archive.create_archive,
                        settings,
                        safety,
                    )
                    _write(path, record)
                    with TemporaryDirectory(
                        prefix=".restore-", dir=settings.backup_dir
                    ) as temporary:
                        work = Path(temporary)
                        record["stage"] = "validating_archive"
                        _write(path, record)
                        await asyncio.to_thread(backup_archive.unpack, settings, source, work)
                        record["stage"] = "restoring_database"
                        _write(path, record)
                        await asyncio.to_thread(backup_archive.restore_database, settings, work)
                        record["stage"] = "restoring_images"
                        _write(path, record)
                        await asyncio.to_thread(backup_archive.restore_images, settings, work)
                    record["stage"] = "verifying"
                    _write(path, record)
                    await verify(connection, settings)
                    from app.core import backup_metadata

                    await backup_metadata.recover(settings, connection, source, force=True)
                except Exception as error:
                    record["status"] = "failed"
                    record["error_code"] = (
                        str(error)
                        if isinstance(error, backup_archive.ArchiveError)
                        else "restore_failed"
                    )
                    _write(path, record)
                    # Preserve evidence and keep the API startup interlock closed.
                    raise backup_archive.ArchiveError(f"restore_failed:{restore_id}") from error
                record["status"] = "succeeded"
                record["stage"] = "complete"
                _write(path, record)
                return record
    finally:
        await engine.dispose()


async def confirm(
    settings: Settings, restore_id: str, *, recovered: bool = False
) -> dict[str, Any]:
    path = journal_path(settings, restore_id)
    record: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    try:
        with filesystem_presence(settings, shared=True):
            async with (
                engine.connect() as connection,
                session_lock(connection, API_LOCK, shared=True) as locked,
            ):
                if not locked:
                    raise backup_archive.ArchiveError("restore_in_progress")
                await verify(connection, settings)
    finally:
        await engine.dispose()
    if recovered:
        if record["status"] not in {"failed", "running"}:
            raise ValueError("restore_not_failed")
        record["resolved"] = True
        # A failed restore's safety archive stays protected for Developer review.
    else:
        if record["status"] != "succeeded":
            raise ValueError("restore_not_successful")
        record["stable"] = True
        record["confirmed_at"] = now_utc().isoformat()
    _write(path, record)
    return record


def prune_safety(settings: Settings) -> None:
    for record in journals(settings):
        if (
            record["status"] == "succeeded"
            and record["stable"]
            and not record.get("pruned")
            and now_utc() - datetime.fromisoformat(record["created_at"])
            >= timedelta(days=SAFETY_DAYS)
        ):
            target = safety_path(settings, record)
            target.unlink(missing_ok=True)
            record["pruned"] = True
            _write(journal_path(settings, record["id"]), record)
