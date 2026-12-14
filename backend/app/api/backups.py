"""Admin-only backup jobs, encrypted downloads and independently saved settings."""

from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from app.api.deps import SessionDep, SettingsDep, api_error, require
from app.api.developer import Confirmation, confirm
from app.core import backups
from app.core.accounts import record_event
from app.core.backup_policy import MASK, BackupConfig, read_config, save_config
from app.core.policy import Action
from app.core.scheduler import wake_backups
from app.models import BackupRecord, BackupUpload, User

router = APIRouter(prefix="/api/backups", tags=["backups"])
Manager = Annotated[User, Depends(require(Action.BACKUP_MANAGE))]


def output(row: BackupRecord, upload: BackupUpload | None = None) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "trigger": row.trigger,
        "status": row.status,
        "stage": row.stage,
        "attempts": row.attempts,
        "filename": row.filename,
        "size": row.size,
        "sha256": row.sha256,
        "error_code": row.error_code,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
        "next_attempt_at": row.next_attempt_at.isoformat() if row.status == "retry_wait" else None,
        "s3_status": upload.status if upload else "skipped",
        "s3_attempts": upload.attempts if upload else 0,
        "s3_error_code": upload.error_code if upload else None,
    }


class ConfigPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    # Validate the merged configuration, preserving omitted fields and saved secrets.
    time: str | None = None
    timezone: str | None = None
    retention_days: int | None = None
    s3_enabled: bool | None = None
    s3_endpoint: str | None = None
    s3_bucket: str | None = None
    s3_region: str | None = None
    s3_access_key: str | None = None
    s3_secret_key: str | None = None


@router.get("/settings")
async def settings_get(_: Manager, session: SessionDep, settings: SettingsDep) -> dict[str, Any]:
    try:
        config = await read_config(session, settings)
    except ValueError:
        raise api_error(503, "backup_settings_unreadable") from None
    return {
        "config": config.masked(),
        "available": settings.backup_available,
    }


@router.patch("/settings")
async def settings_patch(
    body: ConfigPatch, user: Manager, session: SessionDep, settings: SettingsDep
) -> dict[str, Any]:
    try:
        previous = await read_config(session, settings)
        changes = body.model_dump(exclude_unset=True)
        for field in ("s3_access_key", "s3_secret_key"):
            if changes.get(field) == MASK:
                changes.pop(field)
        config = BackupConfig.model_validate(previous.model_dump() | changes)
        if config.s3_enabled and not config.s3_configured:
            raise ValueError("incomplete_s3_settings")
        await save_config(session, settings, config)
    except ValueError:
        raise api_error(422, "invalid_backup_settings") from None
    record_event(
        session,
        "backup_settings_changed",
        user=user,
        details={"fields": sorted(body.model_fields_set)},
    )
    await session.commit()
    return {
        "config": config.masked(),
        "available": settings.backup_available,
    }


@router.get("")
async def listing(
    _: Manager,
    session: SessionDep,
    settings: SettingsDep,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
) -> dict[str, Any]:
    rows = (
        await session.execute(
            select(BackupRecord, BackupUpload)
            .outerjoin(
                BackupUpload,
                BackupUpload.backup_id == BackupRecord.id,
            )
            .order_by(BackupRecord.created_at.desc(), BackupRecord.id.desc())
            .offset(offset)
            .limit(limit + 1)
        )
    ).all()
    return {
        "items": [
            output(row, upload)
            | {
                "local_available": bool(
                    row.filename and backups.archive_path(settings, row).is_file()
                )
            }
            for row, upload in rows[:limit]
        ],
        "next_offset": offset + limit if len(rows) > limit else None,
    }


@router.post("", status_code=202)
async def trigger(_: Manager, session: SessionDep, settings: SettingsDep) -> dict[str, Any]:
    try:
        _key = settings.backup_key
    except RuntimeError:
        raise api_error(503, "backup_not_configured") from None
    row = await backups.enqueue(session, "manual")
    result = output(row)
    await session.commit()
    wake_backups()
    return result


async def _get(session: SessionDep, backup_id: UUID) -> BackupRecord:
    row = await session.get(BackupRecord, backup_id)
    if row is None:
        raise api_error(404, "backup_not_found")
    return row


@router.get("/{backup_id}")
async def detail(backup_id: UUID, _: Manager, session: SessionDep) -> dict[str, Any]:
    row = await _get(session, backup_id)
    upload = await session.scalar(select(BackupUpload).where(BackupUpload.backup_id == row.id))
    return output(row, upload)


@router.get("/{backup_id}/download")
async def download(
    backup_id: UUID, _: Manager, session: SessionDep, settings: SettingsDep
) -> FileResponse:
    row = await _get(session, backup_id)
    if row.status != "succeeded":
        raise api_error(409, "backup_not_available")
    path = backups.archive_path(settings, row)
    if not path.is_file():
        raise api_error(404, "backup_file_missing")
    return FileResponse(
        path,
        filename=row.filename,
        media_type="application/octet-stream",
        headers={"Cache-Control": "no-store"},
    )


@router.post("/{backup_id}/retry-upload")
async def retry_upload(
    backup_id: UUID, _: Manager, session: SessionDep, settings: SettingsDep
) -> dict[str, Any]:
    backup = await _get(session, backup_id)
    upload = await session.scalar(
        select(BackupUpload)
        .where(
            BackupUpload.backup_id == backup.id,
        )
        .with_for_update()
    )
    if backup.status != "succeeded" or upload is None or upload.status != "failed":
        raise api_error(409, "upload_not_failed")
    from app.core.crypto import decrypt, encrypt
    from app.core.security import now_utc

    previous = BackupConfig.model_validate_json(decrypt(upload.destination, settings))
    current = await read_config(session, settings)
    if not current.s3_configured:
        raise api_error(409, "s3_not_configured")
    if (previous.s3_endpoint, previous.s3_bucket) != (current.s3_endpoint, current.s3_bucket):
        raise api_error(409, "s3_destination_changed")
    upload.destination = encrypt(current.model_dump_json(), settings)
    upload.status = "pending"
    upload.attempts = 0
    upload.error_code = None
    upload.next_attempt_at = now_utc()
    await session.commit()
    wake_backups()
    return output(backup, upload)


@router.delete("/{backup_id}")
async def delete(
    backup_id: UUID,
    body: Confirmation,
    user: Manager,
    session: SessionDep,
    settings: SettingsDep,
    request: Request,
) -> dict[str, Any]:
    from app.core import host_client

    await confirm(body, user, session, settings, request)
    await session.commit()
    return await host_client.call(
        settings,
        "POST",
        "/jobs",
        {"action": "delete-backup", "backup_id": str(backup_id), "actor": user.username},
    )
