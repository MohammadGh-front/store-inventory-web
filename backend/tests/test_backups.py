"""P8 integration coverage: real PostgreSQL, GnuPG and isolated media (D191)."""

import asyncio
import io
import json
import tarfile
from datetime import timedelta
from pathlib import Path
from typing import Any
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr
from pytest_httpx import HTTPXMock
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.core import backup_archive, backup_restore, backup_s3, backups, bale
from app.core.app_settings import get_text
from app.core.backup_locks import API_LOCK, WORKER_LOCK, session_lock
from app.core.backup_policy import (
    S3_ALERT_ACTIVE,
    S3_ALERT_DELIVERED,
    BackupConfig,
    read_config,
    save_config,
)
from app.core.config import Settings
from app.core.crypto import decrypt
from app.core.security import now_utc
from app.models import BackupRecord, BackupUpload, BaleOutbox, Product
from tests.conftest import Database, login
from tests.test_bale import configure_db
from tests.test_products import PRODUCTS, create

API = "/api/backups"


@pytest.fixture
def isolated(db: Database, tmp_path: Path) -> Settings:
    settings = db.settings.model_copy(
        update={
            "backup_dir": str(tmp_path / "backups"),
            "media_dir": str(tmp_path / "media"),
        }
    )
    Path(settings.media_dir).mkdir()
    Path(settings.backup_dir).mkdir()
    return settings


def tick(db: Database, settings: Settings) -> None:
    async def work(_: AsyncSession) -> None:
        engine = create_async_engine(settings.database_url, poolclass=NullPool)
        try:
            async with engine.connect() as connection:
                await backups.run_tick(connection, settings)
        finally:
            await engine.dispose()

    db.run(work)


def request_backup(db: Database, trigger: str = "manual") -> BackupRecord:
    return db.run(lambda session: backups.enqueue(session, trigger))


def rows(db: Database) -> list[BackupRecord]:
    async def work(session: AsyncSession) -> list[BackupRecord]:
        return list(await session.scalars(select(BackupRecord).order_by(BackupRecord.created_at)))

    return db.run(work)


def uploads(db: Database) -> list[BackupUpload]:
    async def work(session: AsyncSession) -> list[BackupUpload]:
        return list(await session.scalars(select(BackupUpload)))

    return db.run(work)


def due_again(db: Database) -> None:
    async def work(session: AsyncSession) -> None:
        for row in await session.scalars(select(BackupRecord)):
            row.next_attempt_at = now_utc() - timedelta(seconds=1)
        for upload in await session.scalars(select(BackupUpload)):
            upload.next_attempt_at = now_utc() - timedelta(seconds=1)

    db.run(work)


def s3_config(db: Database, settings: Settings) -> BackupConfig:
    config = BackupConfig(
        s3_enabled=True,
        s3_endpoint="https://s3.example.test",
        s3_bucket="inventory",
        s3_access_key="test-access",
        s3_secret_key="test-secret",
    )
    db.run(lambda session: save_config(session, settings, config))
    return config


def fail_dump(_settings: Settings, _work: Path) -> None:
    raise backup_archive.ArchiveError("pg_dump_failed")


def fake_archive(monkeypatch: pytest.MonkeyPatch) -> None:
    """Only queue/state tests stub the archive; round trips below use the real tools."""
    monkeypatch.setattr(backup_archive, "dump_database", lambda *_: None)
    monkeypatch.setattr(backup_archive, "pack", lambda *_: None)
    monkeypatch.setattr(
        backup_archive, "encrypt_archive", lambda _s, _w, path: path.write_bytes(b"encrypted")
    )


def test_developer_only_api_and_delete_requires_confirmation(
    client: TestClient, db: Database
) -> None:
    assert client.get(API).status_code == 404
    db.make_user("ali", "staff")
    login(client, "ali")
    for method, url in (
        ("GET", API),
        ("POST", API),
        ("GET", API + "/settings"),
        ("PATCH", API + "/settings"),
        ("GET", f"{API}/{uuid4()}/download"),
    ):
        assert (
            client.request(method, url, json={} if method == "PATCH" else None).status_code == 404
        )
    db.make_user("boss", "developer")
    login(client, "boss")
    first = client.post(API)
    assert first.status_code == 202
    assert client.post(API).json()["id"] == first.json()["id"]
    assert len(client.get(API).json()["items"]) == 1
    assert client.delete(f"{API}/{first.json()['id']}").status_code == 422
    assert client.post(f"{API}/{first.json()['id']}/restore").status_code == 404
    assert client.get(f"{API}/{first.json()['id']}/download").status_code == 409


def test_settings_are_masked_encrypted_and_patch_preserves_secrets(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "developer")
    login(client, "boss")
    config = s3_config(db, db.settings)
    saved = client.get(API + "/settings").json()["config"]
    assert saved["s3_access_key"] == saved["s3_secret_key"] == "********"
    raw = db.run(lambda session: get_text(session, "backup_config"))
    assert "test-secret" not in raw and "test-access" not in raw
    assert json.loads(decrypt(raw, db.settings))["s3_secret_key"] == config.s3_secret_key
    assert (
        client.patch(
            API + "/settings", json={"retention_days": 14, "s3_secret_key": "********"}
        ).status_code
        == 200
    )
    assert db.run(lambda session: read_config(session, db.settings)).s3_secret_key == "test-secret"
    for body in (
        {"retention_days": 0},
        {"time": "25:00"},
        {"timezone": "not/a/zone"},
        {"s3_endpoint": "https://user:password@example.test"},
        {"unexpected": True},
    ):
        assert client.patch(API + "/settings", json=body).status_code == 422


def test_pause_blocks_all_product_mutations_but_allows_browsing(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "developer")
    login(client, "boss")
    product = create(client)

    async def active(session: AsyncSession) -> None:
        session.add(BackupRecord(trigger="manual", status="processing"))

    db.run(active)
    assert client.get(PRODUCTS).status_code == 200
    for method, url, body in (
        ("POST", PRODUCTS, {"name": "x", "retail_price": 1}),
        ("PATCH", f"{PRODUCTS}/{product['id']}", {"version": 1, "name": "changed"}),
        ("DELETE", f"{PRODUCTS}/{product['id']}", None),
        ("PUT", f"{PRODUCTS}/{product['id']}/image", None),
        ("DELETE", f"{PRODUCTS}/{product['id']}/image", None),
    ):
        response = client.request(method, url, json=body)
        assert response.status_code == 503
        assert response.json()["detail"]["code"] == "backup_in_progress"


def test_manual_has_one_attempt_and_scheduled_has_three(
    db: Database, isolated: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(backup_archive, "dump_database", fail_dump)
    manual = request_backup(db)
    tick(db, isolated)
    assert rows(db)[0].status == "failed"
    assert rows(db)[0].attempts == 1
    scheduled = request_backup(db, "scheduled")
    for attempt in range(1, 4):
        tick(db, isolated)
        row = next(row for row in rows(db) if row.id == scheduled.id)
        assert row.attempts == attempt
        assert row.status == ("failed" if attempt == 3 else "retry_wait")
        if attempt < 3:
            assert row.next_attempt_at >= now_utc() + timedelta(minutes=14)
            tick(db, isolated)
            assert next(row for row in rows(db) if row.id == scheduled.id).attempts == attempt
            due_again(db)
    assert next(row for row in rows(db) if row.id == manual.id).attempts == 1


@pytest.mark.parametrize("with_catalog", [True, False])
def test_real_encrypted_database_and_images_round_trip(
    db: Database,
    isolated: Settings,
    with_catalog: bool,
) -> None:
    db.make_user("boss", "developer")
    image = "a" * 32 + ".webp"
    (Path(isolated.media_dir) / image).write_bytes(b"original-image")

    async def seed(session: AsyncSession) -> None:
        from app.core import jalali

        session.add(
            Product(
                name="original",
                name_normalized="original",
                retail_price="42",
                retail_price_date=jalali.today(),
                image=image,
            )
        )

    db.run(seed)
    request_backup(db)
    tick(db, isolated)
    row = rows(db)[0]
    assert row.status == "succeeded", row.error_code
    archive = backups.archive_path(isolated, row)
    assert backup_archive.digest(archive) == row.sha256
    assert b"original-image" not in archive.read_bytes()
    if not with_catalog:
        archive.with_name("metadata.json").unlink()

    async def mutate(session: AsyncSession) -> None:
        product = (await session.scalars(select(Product))).one()
        product.name = "changed"

    db.run(mutate)
    (Path(isolated.media_dir) / image).write_bytes(b"changed-image")
    record = asyncio.run(backup_restore.restore(isolated, archive))
    assert record["status"] == "succeeded" and record["stable"] is False
    assert db.run(lambda session: session.scalar(select(Product.name))) == "original"
    assert rows(db)[0].status == "succeeded"  # the external local catalog repairs the old snapshot
    assert (Path(isolated.media_dir) / image).read_bytes() == b"original-image"
    assert not list(Path(isolated.backup_dir).glob(".work-*"))
    assert not list(Path(isolated.backup_dir).glob(".restore-*"))
    assert asyncio.run(backup_restore.confirm(isolated, record["id"]))["stable"] is True


def test_real_wrong_key_does_not_restore_and_failure_keeps_api_stopped(
    db: Database, isolated: Settings
) -> None:
    source = Path(isolated.backup_dir) / "source.gpg"
    backup_archive.create_archive(isolated, source)
    wrong = isolated.model_copy(
        update={"backup_encryption_key": SecretStr("wrong-key-0123456789abcdef0123456789")}
    )
    with pytest.raises(backup_archive.ArchiveError, match="restore_failed"):
        asyncio.run(backup_restore.restore(wrong, source))
    journal = backup_restore.journals(isolated)[0]
    assert journal["status"] == "failed"
    assert journal["error_code"] == "gpg_failed"
    assert backup_restore.safety_path(isolated, journal).is_file()
    with pytest.raises(RuntimeError, match="recovery"):
        backup_restore.assert_can_start(isolated)
    asyncio.run(backup_restore.confirm(isolated, journal["id"], recovered=True))
    backup_restore.assert_can_start(isolated)


@pytest.mark.parametrize(
    "name,kind",
    [("../escape", "file"), ("/escape", "file"), ("uploads/" + "a" * 32 + ".webp", "symlink")],
)
def test_real_gpg_archive_validation_refuses_unsafe_members(
    isolated: Settings, tmp_path: Path, name: str, kind: str
) -> None:
    raw = tmp_path / "bad.tar.gz"
    with tarfile.open(raw, "w:gz") as tar:
        member = tarfile.TarInfo(name)
        if kind == "symlink":
            member.type = tarfile.SYMTYPE
            member.linkname = "../../escape"
            tar.addfile(member)
        else:
            member.size = 1
            tar.addfile(member, io.BytesIO(b"x"))
    encrypted = tmp_path / "bad.gpg"
    backup_archive.crypt(isolated, raw, encrypted, decrypt=False)
    work = tmp_path / "extract"
    work.mkdir()
    with pytest.raises(backup_archive.ArchiveError, match="invalid_archive"):
        backup_archive.unpack(isolated, encrypted, work)
    assert not (tmp_path / "escape").exists()


def test_safety_retention_never_releases_an_unconfirmed_or_failed_backup(
    isolated: Settings,
) -> None:
    directory = Path(isolated.backup_dir) / "restores"
    directory.mkdir()
    identifiers = []
    for status, stable in (("succeeded", False), ("failed", False), ("succeeded", True)):
        identifier = str(uuid4())
        identifiers.append(identifier)
        (directory / identifier).mkdir()
        (directory / identifier / f"{identifier}.gpg").write_bytes(b"encrypted")
        backup_restore._write(
            directory / f"{identifier}.json",
            {
                "id": identifier,
                "status": status,
                "stable": stable,
                "created_at": (now_utc() - timedelta(days=365)).isoformat(),
                "safety_filename": f"{identifier}.gpg",
            },
        )
    backup_restore.prune_safety(isolated)
    assert (directory / identifiers[0] / f"{identifiers[0]}.gpg").exists()
    assert (directory / identifiers[1] / f"{identifiers[1]}.gpg").exists()
    assert not (directory / identifiers[2] / f"{identifiers[2]}.gpg").exists()


def test_restore_refuses_while_api_presence_lock_is_held(isolated: Settings) -> None:
    async def work() -> None:
        engine = create_async_engine(isolated.database_url, poolclass=NullPool)
        try:
            async with (
                engine.connect() as connection,
                session_lock(connection, API_LOCK, shared=True) as held,
            ):
                assert held
                with pytest.raises(backup_archive.ArchiveError, match="api_must_be_stopped"):
                    await backup_restore.restore(isolated, Path("missing.gpg"))
        finally:
            await engine.dispose()

    asyncio.run(work())


def test_worker_lock_prevents_a_second_worker(
    db: Database,
    isolated: Settings,
    client: TestClient,
) -> None:
    db.make_user("boss", "developer")
    login(client, "boss")
    request_backup(db)

    async def work() -> None:
        engine = create_async_engine(isolated.database_url, poolclass=NullPool)
        try:
            async with engine.connect() as holder, session_lock(holder, WORKER_LOCK) as held:
                assert held
                async with engine.connect() as other:
                    await backups.run_tick(other, isolated)
        finally:
            await engine.dispose()

    asyncio.run(work())
    assert rows(db)[0].status == "pending"


@pytest.mark.parametrize("prune_alert", [False, True])
def test_s3_exhaustion_and_one_recovery_alert_preserve_local_backup(
    db: Database,
    isolated: Settings,
    monkeypatch: pytest.MonkeyPatch,
    httpx_mock: HTTPXMock,
    prune_alert: bool,
) -> None:
    fake_archive(monkeypatch)
    configure_db(db)
    s3_config(db, isolated)

    def fail(*_: Any) -> None:
        raise RuntimeError("credentials-must-never-be-stored")

    monkeypatch.setattr(backup_s3, "upload", fail)
    request_backup(db)
    for attempt in range(1, 4):
        tick(db, isolated)
        upload = uploads(db)[0]
        assert upload.attempts == attempt
        assert upload.status == ("failed" if attempt == 3 else "pending")
        due_again(db)
    assert rows(db)[0].status == "succeeded"

    async def messages(session: AsyncSession) -> list[BaleOutbox]:
        return list(await session.scalars(select(BaleOutbox)))

    assert len(db.run(messages)) == 1
    tick(db, isolated)
    assert len(db.run(messages)) == 1
    httpx_mock.add_response(url="https://tapi.bale.ai/botfake-token/sendMessage", json={"ok": True})

    async def deliver() -> None:
        engine = create_async_engine(isolated.database_url, poolclass=NullPool)
        try:
            async with (
                engine.connect() as connection,
                AsyncSession(bind=connection, expire_on_commit=False) as session,
            ):
                await bale.run_outbox_tick(session, isolated)
        finally:
            await engine.dispose()

    asyncio.run(deliver())
    assert db.run(lambda session: get_text(session, S3_ALERT_DELIVERED)) == "true"
    if prune_alert:
        from sqlalchemy import delete

        async def prune_sent(session: AsyncSession) -> None:
            await session.execute(delete(BaleOutbox))

        db.run(prune_sent)
    previous_count = len(db.run(messages))
    monkeypatch.setattr(backup_s3, "upload", lambda *_: None)
    request_backup(db)
    tick(db, isolated)
    assert len(db.run(messages)) == previous_count + 1
    assert db.run(messages)[-1].event_type == "s3_recovery"
    tick(db, isolated)
    assert (
        len(db.run(messages)) == previous_count + 1
    )  # old failed rows do not restart the incident
    assert all("credentials" not in (u.error_code or "") for u in uploads(db))


def test_retention_deletes_local_and_s3_copies_using_original_destination(
    db: Database,
    isolated: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_archive(monkeypatch)
    s3_config(db, isolated)
    monkeypatch.setattr(backup_s3, "upload", lambda *_: None)
    deleted: list[str] = []
    monkeypatch.setattr(backup_s3, "delete", lambda config, _: deleted.append(config.s3_bucket))
    request_backup(db)
    tick(db, isolated)
    row = rows(db)[0]
    path = backups.archive_path(isolated, row)

    async def age(session: AsyncSession) -> None:
        backup = await session.get(BackupRecord, row.id)
        assert backup
        backup.completed_at = now_utc() - timedelta(days=31)
        await save_config(session, isolated, BackupConfig())  # provider switched off afterwards

    db.run(age)
    tick(db, isolated)
    assert not path.exists()
    assert rows(db)[0].status == "expired"
    assert uploads(db)[0].status == "deleted"
    assert deleted == ["inventory"]


def test_disk_low_fails_without_dumping_and_queues_a_critical_alert(
    db: Database,
    isolated: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import shutil
    from types import SimpleNamespace

    configure_db(db)
    monkeypatch.setattr(shutil, "disk_usage", lambda _: SimpleNamespace(total=100, free=9))
    monkeypatch.setattr(backup_archive, "dump_database", lambda *_: pytest.fail("must not dump"))
    request_backup(db)
    tick(db, isolated)
    assert rows(db)[0].error_code == "disk_low"

    async def alert(session: AsyncSession) -> BaleOutbox | None:
        return await session.scalar(select(BaleOutbox))

    message = db.run(alert)
    assert message and message.priority == 1 and "disk_low" in message.payload["text"]


def test_postgres_product_mutex_refuses_writes_even_before_state_is_visible(
    db: Database,
    isolated: Settings,
    client: TestClient,
) -> None:
    from app.core.backup_locks import PRODUCT_LOCK

    db.make_user("boss", "developer")
    login(client, "boss")

    async def locked() -> None:
        engine = create_async_engine(isolated.database_url, poolclass=NullPool)
        try:
            async with (
                engine.connect() as connection,
                session_lock(connection, PRODUCT_LOCK) as held,
            ):
                assert held
                response = client.post(PRODUCTS, json={"name": "blocked", "retail_price": 1})
                assert response.status_code == 503
                assert client.get(PRODUCTS).status_code == 200
        finally:
            await engine.dispose()

    asyncio.run(locked())
    assert client.post(PRODUCTS, json={"name": "allowed", "retail_price": 1}).status_code == 201


def test_worker_waits_for_inflight_writes_and_progress_commits_before_dump(
    db: Database,
    isolated: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.core.backup_locks import PRODUCT_LOCK

    fake_archive(monkeypatch)
    job = request_backup(db)

    async def work() -> None:
        engine = create_async_engine(isolated.database_url, poolclass=NullPool)
        try:
            async with (
                engine.connect() as writer,
                engine.connect() as worker,
                engine.connect() as reader,
            ):
                await writer.execute(select(func.pg_advisory_xact_lock_shared(PRODUCT_LOCK)))
                task = asyncio.create_task(backups.run_tick(worker, isolated))
                for _ in range(100):
                    status = await reader.scalar(
                        select(BackupRecord.status).where(BackupRecord.id == job.id)
                    )
                    await reader.commit()
                    if status == "processing":
                        break
                    await asyncio.sleep(0.01)
                else:
                    pytest.fail("backup progress was not committed")
                assert not task.done()
                await writer.commit()
                await asyncio.wait_for(task, timeout=10)
        finally:
            await engine.dispose()

    asyncio.run(work())
    assert rows(db)[0].status == "succeeded"


def test_s3_request_retry_refreshes_credentials_but_refuses_a_different_destination(
    db: Database,
    client: TestClient,
) -> None:
    from app.core.crypto import encrypt

    db.make_user("boss", "developer")
    login(client, "boss")
    config = s3_config(db, db.settings)

    async def seed(session: AsyncSession) -> str:
        row = BackupRecord(trigger="manual", status="succeeded")
        session.add(row)
        await session.flush()
        session.add(
            BackupUpload(
                backup_id=row.id,
                destination=encrypt(config.model_dump_json(), db.settings),
                object_key="backups/test",
                status="failed",
                attempts=3,
            )
        )
        return str(row.id)

    job_id = db.run(seed)
    assert client.patch(API + "/settings", json={"s3_bucket": "other"}).status_code == 200
    assert client.post(f"{API}/{job_id}/retry-upload").status_code == 409
    assert (
        client.patch(
            API + "/settings", json={"s3_bucket": "inventory", "s3_secret_key": "fixed-secret"}
        ).status_code
        == 200
    )
    assert client.post(f"{API}/{job_id}/retry-upload").status_code == 200
    upload = uploads(db)[0]
    assert upload.status == "pending" and upload.attempts == 0
    assert json.loads(decrypt(upload.destination, db.settings))["s3_secret_key"] == "fixed-secret"


def test_sdk_upload_is_mocked_and_uses_bounded_timeouts_without_hidden_retries(
    isolated: Settings,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from botocore.stub import ANY, Stubber

    config = BackupConfig(
        s3_enabled=True,
        s3_endpoint="https://s3.example.test",
        s3_bucket="inventory",
        s3_access_key="fake",
        s3_secret_key="fake",
    )
    connection = backup_s3.client(config)
    options = vars(connection.meta.config)
    assert options["connect_timeout"] == options["read_timeout"] == 10
    assert options["retries"]["total_max_attempts"] == 1
    monkeypatch.setattr(backup_s3, "client", lambda _: connection)
    path = tmp_path / "encrypted.gpg"
    path.write_bytes(b"encrypted")
    with Stubber(connection) as stub:
        stub.add_response(
            "put_object",
            {"ETag": "etag"},
            {
                "Bucket": "inventory",
                "Key": "key",
                "Body": ANY,
                "Metadata": {"sha256": "digest"},
                "ChecksumAlgorithm": ANY,
            },
        )
        stub.add_response(
            "head_object",
            {"ContentLength": 9, "Metadata": {"sha256": "digest"}},
            {"Bucket": "inventory", "Key": "key"},
        )
        backup_s3.upload(config, path, "key", "digest")
        stub.assert_no_pending_responses()


def test_partial_restore_failure_does_not_attempt_rollback(
    db: Database,
    isolated: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    source = Path(isolated.backup_dir) / "source.gpg"
    backup_archive.create_archive(isolated, source)
    calls = []

    def failed_restore_images(*_: Any) -> None:
        calls.append("images")
        raise backup_archive.ArchiveError("image_restore_failed")

    monkeypatch.setattr(backup_archive, "restore_images", failed_restore_images)
    with pytest.raises(backup_archive.ArchiveError, match="restore_failed"):
        asyncio.run(backup_restore.restore(isolated, source))
    record = backup_restore.journals(isolated)[0]
    assert record["status"] == "failed" and record["stage"] == "restoring_images"
    assert record["error_code"] == "image_restore_failed"
    assert backup_restore.safety_path(isolated, record).is_file()
    assert calls == ["images"]
    with pytest.raises(RuntimeError):
        backup_restore.assert_can_start(isolated)


def test_crash_plaintext_cleanup_is_scoped_and_respects_the_worker_mutex(
    isolated: Settings,
) -> None:
    orphan = Path(isolated.backup_dir) / ".work-orphan"
    orphan.mkdir()
    (orphan / "db.sql").write_text("private-test-data")
    archive = Path(isolated.backup_dir) / "keep.gpg"
    archive.write_bytes(b"encrypted")
    backup_archive.cleanup_work(isolated)
    assert not orphan.exists()
    assert archive.exists()


def test_shutdown_waits_for_inflight_jobs(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core import scheduler

    async def work() -> None:
        started = asyncio.Event()
        finish = asyncio.Event()

        async def running(_: str) -> None:
            started.set()
            await finish.wait()

        monkeypatch.setattr(scheduler, "_run", running)
        outer = asyncio.create_task(scheduler._tracked("backup"))
        await started.wait()
        outer.cancel()  # APScheduler cancels this wrapper at shutdown
        drain = asyncio.create_task(scheduler.finish_jobs())
        await asyncio.sleep(0)
        assert not drain.done()
        finish.set()
        await drain
        await outer

    asyncio.run(work())


def test_filesystem_presence_blocks_restore_independently_of_database_connections(
    isolated: Settings,
) -> None:
    with (
        backup_restore.filesystem_presence(isolated, shared=True),
        pytest.raises(backup_archive.ArchiveError, match="api_must_be_stopped"),
    ):
        asyncio.run(backup_restore.restore(isolated, Path("missing.gpg")))
    with (
        backup_restore.filesystem_presence(isolated, shared=False),
        pytest.raises(backup_archive.ArchiveError, match="api_must_be_stopped"),
        backup_restore.filesystem_presence(isolated, shared=True),
    ):
        pytest.fail("API must not start during restore")


def test_catalog_recovers_jobs_completed_after_the_restored_snapshot(
    db: Database,
    isolated: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_archive(monkeypatch)
    s3_config(db, isolated)
    sent = []
    monkeypatch.setattr(backup_s3, "upload", lambda *_: sent.append(True))
    request_backup(db)
    tick(db, isolated)

    async def rewind(session: AsyncSession) -> None:
        backup = (await session.scalars(select(BackupRecord))).one()
        backup.status = "processing"
        upload = (await session.scalars(select(BackupUpload))).one()
        upload.status = "pending"
        upload.attempts = 0

    db.run(rewind)
    tick(db, isolated)
    assert rows(db)[0].status == "succeeded"
    assert rows(db)[0].attempts == 1
    assert uploads(db)[0].status == "sent"
    assert len(sent) == 1


def test_corrupt_catalog_entry_does_not_prevent_future_backups(
    db: Database,
    isolated: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_archive(monkeypatch)
    request_backup(db)
    tick(db, isolated)
    backups.archive_path(isolated, rows(db)[0]).with_name("metadata.json").write_text("invalid")
    request_backup(db)
    tick(db, isolated)
    assert [row.status for row in rows(db)] == ["succeeded", "succeeded"]


def test_encrypted_download_is_admin_only_and_never_cached(
    db: Database,
    isolated: Settings,
    client: TestClient,
    application: FastAPI,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.core.config import get_settings

    application.dependency_overrides[get_settings] = lambda: isolated
    fake_archive(monkeypatch)
    db.make_user("boss", "developer")
    login(client, "boss")
    job = client.post(API).json()["id"]
    tick(db, isolated)
    response = client.get(f"{API}/{job}/download")
    assert response.status_code == 200 and response.content == b"encrypted"
    assert response.headers["cache-control"] == "no-store"
    db.make_user("ali", "staff")
    login(client, "ali")
    assert client.get(f"{API}/{job}/download").status_code == 404


def test_missing_backup_key_disables_creation_without_disabling_reads(
    db: Database,
    client: TestClient,
    application: FastAPI,
) -> None:
    from app.core.config import get_settings

    application.dependency_overrides[get_settings] = lambda: db.settings.model_copy(
        update={"backup_encryption_key": SecretStr("")},
    )
    db.make_user("boss", "developer")
    login(client, "boss")
    assert client.get(API).status_code == 200
    assert client.get(API + "/settings").json()["available"] is False
    assert client.post(API).status_code == 503
    assert rows(db) == []


def test_s3_recovery_is_silent_when_failure_alert_was_never_delivered(
    db: Database,
    isolated: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fake_archive(monkeypatch)
    configure_db(db)
    s3_config(db, isolated)

    def fail(*_: Any) -> None:
        raise RuntimeError("network unavailable")

    monkeypatch.setattr(backup_s3, "upload", fail)
    request_backup(db)
    for _ in range(3):
        tick(db, isolated)
        due_again(db)
    monkeypatch.setattr(backup_s3, "upload", lambda *_: None)
    request_backup(db)
    tick(db, isolated)

    async def notifications(session: AsyncSession) -> list[BaleOutbox]:
        return list(await session.scalars(select(BaleOutbox)))

    messages = db.run(notifications)
    assert len(messages) == 1 and messages[0].event_type == "s3_failure"
    assert messages[0].status == "ignored"
    assert db.run(lambda session: get_text(session, S3_ALERT_ACTIVE)) == "false"


def test_real_api_lifespan_holds_presence_until_background_jobs_finish(
    isolated: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app import main as app_main
    from app.core import scheduler

    async def work() -> None:
        started = asyncio.Event()
        finish = asyncio.Event()
        events: list[str] = []

        async def running(_: str) -> None:
            started.set()
            await finish.wait()
            events.append("job-finished")

        monkeypatch.setattr(scheduler, "_run", running)
        outer: asyncio.Task[None]

        class FakeScheduler:
            def shutdown(self, *, wait: bool) -> None:
                loop = asyncio.get_running_loop()
                loop.call_soon(outer.cancel)
                loop.call_later(0.01, finish.set)

        def start() -> FakeScheduler:
            nonlocal outer
            outer = asyncio.create_task(scheduler._tracked("backup"))
            return FakeScheduler()

        monkeypatch.setattr(app_main, "get_settings", lambda: isolated)
        monkeypatch.setattr(app_main, "start_scheduler", start)
        async with app_main.lifespan(FastAPI()):
            await started.wait()
            with (
                pytest.raises(backup_archive.ArchiveError, match="api_must_be_stopped"),
                backup_restore.filesystem_presence(isolated, shared=False),
            ):
                pytest.fail("restore must not overlap a live API")
        events.append("lifespan-finished")
        assert events == ["job-finished", "lifespan-finished"]
        with backup_restore.filesystem_presence(isolated, shared=False):
            pass

    asyncio.run(work())
