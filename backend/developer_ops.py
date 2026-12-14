"""Fixed maintenance CLI called only by the root-owned host helper.

No raw SQL, shell, git ref, executable or arbitrary filesystem path is accepted.
"""

import argparse
import asyncio
import json
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import backup_archive, backup_restore
from app.core.accounts import find_user
from app.core.backup_locks import API_LOCK, WORKER_LOCK, session_lock
from app.core.config import get_settings
from app.core.developer_backups import delete_backup, stage_restore
from app.core.security import now_utc
from app.db.session import dispose_engine, get_engine


async def execute(action: str, values: list[str]) -> dict[str, Any]:
    settings = get_settings()
    if action == "schema":
        async with get_engine().connect() as connection:
            revision = await connection.scalar(text("SELECT version_num FROM alembic_version"))
        return {
            "current": revision,
            "head": ScriptDirectory.from_config(Config("alembic.ini")).get_current_head(),
        }
    if action == "stage-restore":
        path = await stage_restore(settings, values[0], values[1])
        return {"staging_id": path.stem}
    if action == "restore-staged":
        staging_id = str(UUID(values[0]))
        path = Path(settings.backup_dir) / "staging" / f"{staging_id}.gpg"
        if path.is_symlink() or not path.is_file():
            raise ValueError("invalid_staging_file")
        result = await backup_restore.restore(settings, path)
        # A failed restore intentionally preserves evidence; only success cleans it up.
        path.unlink()
        return result
    if action in {"confirm-stable", "resolve-failure"}:
        return await backup_restore.confirm(
            settings, str(UUID(values[0])), recovered=action == "resolve-failure"
        )
    if action == "delete-backup":
        async with AsyncSession(get_engine(), expire_on_commit=False) as session:
            user = await find_user(session, values[1])
            if user is None or user.role != "developer" or not user.is_active:
                raise ValueError("actor_not_authorized")
        return await delete_backup(settings, UUID(values[0]), user)
    if action == "deploy-safety":
        # Same verified archive format and lock discipline as restore safety.
        with backup_restore.filesystem_presence(settings, shared=False):
            async with (
                get_engine().connect() as connection,
                session_lock(connection, API_LOCK) as api_stopped,
            ):
                if not api_stopped:
                    raise ValueError("api_must_be_stopped")
                async with session_lock(connection, WORKER_LOCK) as worker_stopped:
                    if not worker_stopped:
                        raise ValueError("backup_worker_running")
                    now = now_utc()
                    record: dict[str, Any] = {
                        "id": str(uuid4()),
                        "kind": "deploy",
                        "created_at": now.isoformat(),
                        "status": "running",
                        "stage": "safety_backup",
                        "stable": False,
                        "resolved": False,
                        "safety_filename": f"pre-deploy_{now:%Y-%m-%d_%H-%M-%S}.tar.gz.gpg",
                    }
                    journal = backup_restore.journal_path(settings, record["id"])
                    target = backup_restore.safety_path(settings, record)
                    backup_restore._write(journal, record)
                    try:
                        record["safety_sha256"] = await asyncio.to_thread(
                            backup_archive.create_archive, settings, target
                        )
                    except Exception:
                        record.update(status="failed", error_code="deploy_safety_failed")
                        backup_restore._write(journal, record)
                        raise
                    record.update(status="succeeded", stage="complete")
                    backup_restore._write(journal, record)
                    return record
    raise ValueError("action_not_allowed")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "action",
        choices=(
            "schema",
            "stage-restore",
            "restore-staged",
            "confirm-stable",
            "resolve-failure",
            "delete-backup",
            "deploy-safety",
        ),
    )
    parser.add_argument("values", nargs="*")
    args = parser.parse_args()
    counts = {
        "schema": 0,
        "stage-restore": 2,
        "restore-staged": 1,
        "confirm-stable": 1,
        "resolve-failure": 1,
        "delete-backup": 2,
        "deploy-safety": 0,
    }
    if len(args.values) != counts[args.action]:
        parser.error("Invalid action parameters")

    async def work() -> dict[str, Any]:
        try:
            return await execute(args.action, args.values)
        finally:
            await dispose_engine()

    try:
        result = asyncio.run(work())
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except Exception as error:
        # Journaled restore errors remain available through the Developer panel;
        # never forward SDK, SQL, file paths or passwords from exceptions.
        code = "maintenance_action_failed"
        allowed = {
            "s3_not_configured",
            "invalid_s3_source",
            "disk_low",
            "s3_checksum_missing",
            "s3_checksum_mismatch",
            "s3_size_mismatch",
            "backup_not_available",
            "backup_busy",
            "backup_not_found",
            "api_must_be_stopped",
            "actor_not_authorized",
        }
        if isinstance(error, (ValueError, backup_archive.ArchiveError)) and str(error) in allowed:
            code = str(error)
        elif isinstance(error, backup_archive.ArchiveError) and str(error).startswith(
            "restore_failed:"
        ):
            code = "restore_failed"
        elif args.action == "stage-restore" and args.values[0] == "s3":
            code = "s3_unavailable"
        elif isinstance(detail := getattr(error, "detail", None), dict):
            proposed = detail.get("code")
            if proposed in allowed:
                code = proposed
        print(json.dumps({"error_code": code}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
