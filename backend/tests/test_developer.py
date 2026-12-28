"""Concealment, current-role authorization and safe operation boundaries."""

import hashlib
import io
import threading
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

import host_helper
import manage
from app.core import backup_s3, developer_backups, host_client
from app.core.backup_policy import BackupConfig
from app.core.config import Settings
from app.core.crypto import encrypt
from app.db.session import dispose_engine
from app.models import BackupRecord, BackupUpload, SecurityEvent
from tests.conftest import Database, login

PATHS = [
    "/api/developer/system",
    "/api/developer/users",
    "/api/developer/security-events",
    "/api/developer/operations",
    "/api/developer/s3-backups",
    "/api/developer/safety-backups",
    "/api/developer/deleted-products",
    "/api/developer/system-outbox",
    "/api/backups",
    "/api/backups/settings",
    f"/api/backups/{uuid4()}/download",
]


def test_denied_get_does_not_write_during_maintenance(
    client: TestClient, db: Database, tmp_path: Path, application: FastAPI
) -> None:
    from app.core.config import get_settings

    (tmp_path / "maintenance.json").write_text("{}")
    settings = db.settings.model_copy(update={"developer_socket": str(tmp_path / "control.sock")})
    application.dependency_overrides[get_settings] = lambda: settings
    assert client.get("/api/developer/users").status_code == 404

    async def count(session: AsyncSession) -> list[SecurityEvent]:
        return list(await session.scalars(select(SecurityEvent)))

    assert db.run(count) == []


@pytest.mark.parametrize("role", [None, "admin", "staff"])
def test_hidden_routes_always_404_and_audit(
    role: str | None, client: TestClient, db: Database
) -> None:
    if role:
        db.make_user("person", role)
        login(client, "person")
    for path in PATHS:
        assert client.get(path).status_code == 404
    # Even malformed JSON and missing CSRF must not disclose a privileged route.
    assert (
        client.post(
            "/api/developer/operations", content="{bad", headers={"Origin": "https://evil.test"}
        ).status_code
        == 404
    )

    async def events(session: AsyncSession) -> list[SecurityEvent]:
        return list(
            await session.scalars(
                select(SecurityEvent).where(SecurityEvent.event_type == "developer_access_denied")
            )
        )

    assert len(db.run(events)) == len(PATHS) + 1


def test_developer_access_and_cli_role_revocation(client: TestClient, db: Database) -> None:
    db.make_user("owner", "developer")
    signed_in = login(client, "owner")
    assert signed_in.status_code == 200
    assert "developer_session=" in ";".join(signed_in.headers.get_list("set-cookie"))
    assert client.get("/api/developer/users").status_code == 200
    assert "password_hash" not in client.get("/api/developer/users").text
    assert client.get("/api/backups/settings").status_code == 200
    db.run(lambda session: manage.set_role(session, "owner", "admin"))
    assert client.get("/api/developer/users").status_code == 404
    assert client.get("/api/backups/settings").status_code == 404


def test_hard_navigation_cookie_only_opens_gate(client: TestClient, db: Database) -> None:
    db.make_user("owner", "developer")
    response = login(client, "owner")
    cookie = response.cookies.get("refresh_token")
    # Browser requests to /developer carry only this narrowly scoped cookie.
    token = response.cookies.get("developer_session")
    assert token and cookie
    client.cookies.clear()
    assert (
        client.get(
            "/api/developer/access", headers={"Cookie": f"developer_session={token}"}
        ).status_code
        == 204
    )
    assert (
        client.get(
            "/api/developer/users", headers={"Cookie": f"developer_session={token}"}
        ).status_code
        == 404
    )


def test_confirmation_and_password_before_host_call(
    client: TestClient, db: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    db.make_user("owner", "developer")
    login(client, "owner")
    calls: list[dict[str, Any]] = []

    async def fake(
        _: Settings, method: str, path: str, payload: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        assert method == "POST" and path == "/jobs"
        assert payload is not None
        calls.append(payload)
        return {"id": str(uuid4()), "status": "queued"}

    monkeypatch.setattr(host_client, "call", fake)
    body = {
        "action": "restart",
        "service": "backend",
        "confirmed": True,
        "current_password": "bad-password",
    }
    assert client.post("/api/developer/operations", json=body).status_code == 400
    assert not calls
    body["current_password"] = "Passw0rd"
    assert client.post("/api/developer/operations", json=body).status_code == 202
    assert len(calls) == 1 and "current_password" not in calls[0]
    body["command"] = "rm -rf /"
    assert client.post("/api/developer/operations", json=body).status_code == 422
    assert len(calls) == 1


def test_dashboard_is_real_role_filtered_and_contains_no_backups(
    client: TestClient, db: Database
) -> None:
    for username, role in (("boss", "admin"), ("clerk", "staff")):
        db.make_user(username, role)
        login(client, username)
        response = client.get("/api/dashboard")
        assert response.status_code == 200
        data = response.json()
        assert data["total_products"] == data["changes_today"] == 0
        assert data["recent_changes"] == []
        assert "backup" not in response.text and "database" not in response.text
        assert ("incomplete_products" in data) == (role == "admin")
        assert ("bale_outbox" in data) == (role == "admin")


def test_dashboard_activity_uses_each_actor_display_name_not_username(
    client: TestClient, db: Database
) -> None:
    db.make_user("Admin", "admin")
    db.make_user("Staff", "staff")
    login(client, "Admin")
    created = client.post("/api/products", json={"name": "آزمون نام کاربری", "retail_price": 1000})
    assert created.status_code == 201
    product = created.json()
    login(client, "Staff")
    updated = client.patch(
        f"/api/products/{product['id']}",
        json={"retail_price": 1100, "version": product["version"]},
    )
    assert updated.status_code == 200
    for viewer in ("Admin", "Staff"):
        login(client, viewer)
        recent = client.get("/api/dashboard").json()["recent_changes"]
        assert [row["actor"] for row in recent] == [
            db.user("Staff").display_name,
            db.user("Admin").display_name,
        ]
        assert [row["action"] for row in recent] == ["updated", "created"]
        assert db.user(viewer).display_name != viewer


def test_dashboard_recent_changes_limited_to_5_and_role_filtered(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    db.make_user("clerk", "staff")
    db.make_user("owner", "developer")

    login(client, "boss")
    created = client.post(
        "/api/products",
        json={"name": "کالای داشبورد", "retail_price": 1000, "code": 101, "supplier": "الف"},
    )
    assert created.status_code == 201
    product = created.json()
    first_patch = client.patch(
        f"/api/products/{product['id']}",
        json={"retail_price": 1100, "version": product["version"]},
    )
    assert first_patch.status_code == 200
    product = first_patch.json()

    # Fewer than 5 entries: all available changes appear newest first.
    for username in ("boss", "clerk"):
        login(client, username)
        under_limit = client.get("/api/dashboard").json()
        assert [row["action"] for row in under_limit["recent_changes"]] == ["updated", "created"]
        assert under_limit["changes_today"] == 2

    login(client, "boss")
    for price in (1200, 1300, 1400, 1500):
        updated = client.patch(
            f"/api/products/{product['id']}",
            json={"retail_price": price, "version": product["version"]},
        )
        assert updated.status_code == 200
        product = updated.json()

    code_updated = client.patch(
        f"/api/products/{product['id']}",
        json={"code": 202, "version": product["version"]},
    )
    assert code_updated.status_code == 200
    product = code_updated.json()

    supplier_updated = client.patch(
        f"/api/products/{product['id']}",
        json={"supplier": "ب", "version": product["version"]},
    )
    assert supplier_updated.status_code == 200
    product = supplier_updated.json()

    renamed = client.patch(
        f"/api/products/{product['id']}",
        json={"name": "کالای نهایی", "version": product["version"]},
    )
    assert renamed.status_code == 200

    for username in ("boss", "owner"):
        login(client, username)
        data = client.get("/api/dashboard").json()
        recent = data["recent_changes"]
        assert len(recent) == 5
        assert [row["id"] for row in recent] == sorted((row["id"] for row in recent), reverse=True)
        assert [row["field"] for row in recent] == [
            "name",
            "supplier",
            "code",
            "retail_price",
            "retail_price",
        ]
        assert data["changes_today"] == 9

    login(client, "clerk")
    staff_data = client.get("/api/dashboard").json()
    staff_recent = staff_data["recent_changes"]
    assert len(staff_recent) == 5
    assert [row["id"] for row in staff_recent] == sorted(
        (row["id"] for row in staff_recent), reverse=True
    )
    assert all(row["field"] not in {"code", "supplier"} for row in staff_recent)
    assert [row["field"] for row in staff_recent] == ["name", *(4 * ["retail_price"])]
    assert staff_data["changes_today"] == 7


@pytest.mark.parametrize(
    "payload",
    [
        {"action": "shell", "actor": "owner"},
        {"action": "restart", "service": "db;rm -rf /", "actor": "owner"},
        {"action": "deploy", "version": "main;id", "actor": "owner"},
        {"action": "restore", "source": "s3", "object_key": "../../.env", "actor": "owner"},
        {"action": "restart", "service": "backend", "actor": "owner", "command": "id"},
    ],
)
def test_helper_refuses_non_allowlisted_input(payload: dict[str, Any]) -> None:
    with pytest.raises((host_helper.Rejected, ValueError)):
        host_helper.validate(payload)


def test_helper_redacts_credentials(monkeypatch: pytest.MonkeyPatch, tmp_path: Any) -> None:
    monkeypatch.setattr(host_helper, "REPO", tmp_path)
    (tmp_path / ".env").write_text("JWT_SECRET=private-value-123456\n")
    result = host_helper.redact(
        "INFO started\nsecret=private-value-123456\n"
        "https://bot123:pass@example.test\nAuthorization: abc"
    )
    assert "private-value" not in result and "Authorization:" not in result
    assert "INFO started" in result


def test_certificate_expiry_is_iso_or_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(host_helper, "run", lambda *args: "notAfter=Mar  1 04:00:00 2027 GMT\n")
    assert host_helper.certificate_expiry() == "2027-03-01T04:00:00+00:00"
    monkeypatch.setattr(host_helper, "run", lambda *args: "invalid")
    assert host_helper.certificate_expiry() is None


def test_previous_approved_main_version_stays_selectable_for_rollback(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    import json

    recent, previous, untested = "a" * 40, "b" * 40, "c" * 40
    jobs = tmp_path / "jobs"
    jobs.mkdir()
    (jobs / "last.json").write_text(
        json.dumps({"previous_commit": previous, "request": {"action": "deploy"}})
    )
    (jobs / "unapproved.json").write_text(
        json.dumps({"previous_commit": untested, "request": {"action": "rollback"}})
    )
    for index in range(12):
        (jobs / f"restart-{index}.json").write_text(json.dumps({"request": {"action": "restart"}}))
    monkeypatch.setattr(host_helper, "STATE", tmp_path)
    monkeypatch.setattr(host_helper, "ALLOW_DEPLOY", True)
    monkeypatch.setattr(host_helper, "TOKEN_FILE", tmp_path / "token")
    monkeypatch.setattr(host_helper, "github_token", lambda: "test-token")
    monkeypatch.setattr(host_helper, "current", lambda: {"commit": previous})
    monkeypatch.setattr(host_helper, "ci_approved", lambda commit: commit != untested)

    def run(args: list[str], **kwargs: Any) -> str:
        if args[1] == "log":
            return f"{recent}\tRecent main version"
        if args[1:3] == ["show", "-s"]:
            return "Prior main version"
        if args[1] == "show":
            return '{"protocol": 1}'
        return ""

    monkeypatch.setattr(host_helper, "run", run)
    assert [row["commit"] for row in host_helper.versions()["items"]] == [recent, previous]


def test_private_fetch_keeps_token_out_of_arguments_and_credential_storage(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import base64

    monkeypatch.setattr(host_helper, "github_token", lambda: "test-private-token")
    captured: dict[str, Any] = {}

    def run(args: list[str], **kwargs: Any) -> str:
        captured.update(args=args, **kwargs)
        return ""

    monkeypatch.setattr(host_helper, "run", run)
    host_helper.fetch_main()
    assert "test-private-token" not in " ".join(captured["args"])
    assert captured["args"][-1] == "refs/heads/main:refs/remotes/origin/main"
    environment = captured["environment"]
    assert environment["GIT_CONFIG_KEY_1"] == "credential.helper"
    assert environment["GIT_CONFIG_VALUE_1"] == ""
    assert (
        base64.b64decode(environment["GIT_CONFIG_VALUE_0"].split()[-1])
        == b"x-access-token:test-private-token"
    )
    monkeypatch.setattr(
        host_helper, "current", lambda: {"commit": "a" * 40, "directory": str(host_helper.REPO)}
    )
    _, next_environment = host_helper.compose()
    assert environment["GIT_CONFIG_VALUE_0"] not in next_environment.values()
    assert "--recurse-submodules=no" in captured["args"]


def test_github_token_rejects_embedded_control_characters(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        host_helper,
        "TOKEN_FILE",
        SimpleNamespace(
            is_file=lambda: True,
            stat=lambda: SimpleNamespace(st_uid=0, st_mode=0o100600),
            read_text=lambda: "token\nInjected: header",
        ),
    )
    with pytest.raises(host_helper.Rejected, match="invalid_github_token"):
        host_helper.github_token()


@pytest.mark.parametrize("incompatible_rollback", [False, True])
def test_unsafe_release_transition_never_migrates_or_starts_target(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path, incompatible_rollback: bool
) -> None:
    import json

    target = "b" * 40
    commands: list[list[str]] = []
    monkeypatch.setattr(host_helper, "STATE", tmp_path)
    monkeypatch.setattr(
        host_helper, "current", lambda: {"commit": "a" * 40, "directory": str(tmp_path)}
    )
    monkeypatch.setattr(host_helper, "versions", lambda: {"items": [{"commit": target}]})
    monkeypatch.setattr(host_helper, "run", lambda *args, **kwargs: "")

    def dc(arguments: list[str], **kwargs: Any) -> str:
        commands.append(arguments)
        return json.dumps({"head": host_helper.CONTROL_SCHEMA}) if "schema" in arguments else ""

    def cli(action: str, *args: str) -> dict[str, Any]:
        if action == "schema":
            return {
                "current": "future-schema" if incompatible_rollback else host_helper.CONTROL_SCHEMA
            }
        raise host_helper.Rejected("safety_backup_failed")

    monkeypatch.setattr(host_helper, "dc", dc)
    monkeypatch.setattr(host_helper, "cli", cli)
    payload = {
        "action": "rollback" if incompatible_rollback else "deploy",
        "version": target,
        "actor": "owner",
    }
    with pytest.raises(
        host_helper.Rejected,
        match="database_restore_required" if incompatible_rollback else "safety_backup_failed",
    ):
        host_helper.perform(payload, {"id": str(uuid4())}, tmp_path / "job.json")
    assert not any("alembic" in command or command[0] == "up" for command in commands)
    if incompatible_rollback:
        assert not any(command[0] == "stop" for command in commands)


def test_delete_partial_s3_failure_is_durable_and_retryable(
    db: Database, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.core import backups

    db.make_user("owner", "developer")
    actor = db.user("owner")
    settings = db.settings.model_copy(update={"backup_dir": str(tmp_path)})
    config = BackupConfig(
        s3_enabled=True,
        s3_endpoint="https://s3.example.test",
        s3_bucket="test",
        s3_access_key="key",
        s3_secret_key="secret",
    )
    backup_id = uuid4()
    row = BackupRecord(
        id=backup_id,
        trigger="manual",
        status="succeeded",
        filename="backup_2026-12-14_12-00-00.tar.gz.gpg",
    )
    archive = backups.archive_path(settings, row)
    archive.parent.mkdir(parents=True, exist_ok=True)
    archive.write_bytes(b"encrypted")

    async def seed(session: AsyncSession) -> None:
        session.add(row)
        await session.flush()
        session.add(
            BackupUpload(
                backup_id=backup_id,
                destination=encrypt(config.model_dump_json(), settings),
                object_key=f"backups/{backup_id}/{row.filename}",
                status="sent",
            )
        )

    db.run(seed)
    attempts: list[str] = []

    def remove(_: BackupConfig, key: str) -> None:
        attempts.append(key)
        if len(attempts) == 1:
            raise OSError("network_failure")

    monkeypatch.setattr(backup_s3, "delete", remove)

    async def perform(_: AsyncSession) -> dict[str, Any]:
        try:
            return await developer_backups.delete_backup(settings, backup_id, actor)
        finally:
            await dispose_engine()

    result = db.run(perform)
    assert result["local"] == "deleted" and result["s3"] == "failed_retry_pending"
    assert not archive.exists()

    async def inspect(session: AsyncSession) -> tuple[str, str | None]:
        upload = await session.scalar(select(BackupUpload))
        assert upload
        return upload.status, upload.error_code

    assert db.run(inspect) == ("delete_pending", "s3_delete_failed")
    assert db.run(perform)["s3"] == "deleted"
    assert db.run(inspect) == ("deleted", None)


@pytest.mark.parametrize("status", ["pending", "processing", "retry_wait"])
def test_in_progress_backup_cannot_be_deleted(db: Database, status: str) -> None:
    db.make_user("owner", "developer")
    actor = db.user("owner")
    backup_id = uuid4()

    async def seed(session: AsyncSession) -> None:
        session.add(BackupRecord(id=backup_id, trigger="manual", status=status))

    db.run(seed)

    async def perform(_: AsyncSession) -> None:
        try:
            await developer_backups.delete_backup(db.settings, backup_id, actor)
        finally:
            await dispose_engine()

    with pytest.raises(HTTPException) as error:
        db.run(perform)
    assert error.value.status_code == 409


def test_offsite_download_checks_hash_and_cleans_partial_file(
    db: Database, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    content = b"encrypted-archive-test-content"
    checksum = hashlib.sha256(content).hexdigest()
    settings = db.settings.model_copy(update={"backup_dir": str(tmp_path)})
    config = BackupConfig(
        s3_enabled=True,
        s3_endpoint="https://s3.example.test",
        s3_bucket="test",
        s3_access_key="key",
        s3_secret_key="secret",
    )

    def fake_client(_: BackupConfig) -> Any:
        return SimpleNamespace(
            head_object=lambda **kwargs: {
                "ContentLength": len(content),
                "Metadata": {"sha256": checksum},
            },
            get_object=lambda **kwargs: {"Body": io.BytesIO(content)},
            close=lambda: None,
        )

    monkeypatch.setattr(backup_s3, "client", fake_client)
    key = f"backups/{uuid4()}/backup_2026-12-14_12-00-00.tar.gz.gpg"
    target = tmp_path / "download.gpg"
    developer_backups.download_offsite(config, settings, key, target)
    assert target.read_bytes() == content
    target.unlink()
    checksum = "0" * 64
    with pytest.raises(Exception, match="s3_checksum_mismatch"):
        developer_backups.download_offsite(config, settings, key, target)
    assert not target.exists()


def test_uncertain_job_blocks_new_operations_after_timeout(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(host_helper, "STATE", tmp_path)
    monkeypatch.setattr(host_helper, "SOCKET_DIRECTORY", tmp_path)
    (tmp_path / "request.lock").touch()
    lock = threading.Lock()
    lock.acquire()
    monkeypatch.setattr(host_helper, "BUSY", lock)

    def uncertain(*args: Any) -> dict[str, Any]:
        raise host_helper.UncertainCompletion("maintenance_completion_uncertain")

    monkeypatch.setattr(host_helper, "perform", uncertain)
    job = {"id": str(uuid4()), "status": "queued"}
    host_helper.worker({"action": "migrate", "actor": "owner"}, job)
    assert job["status"] == "failed"
    assert (tmp_path / "blocked.json").exists()
    with pytest.raises(host_helper.Rejected, match="operator_reconciliation_required"):
        host_helper.submit({"action": "restart", "service": "backend", "actor": "owner"})


def test_helper_local_delete_failure_is_not_success(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(host_helper, "STATE", tmp_path)
    monkeypatch.setattr(host_helper, "SOCKET_DIRECTORY", tmp_path)
    (tmp_path / "request.lock").touch()
    lock = threading.Lock()
    lock.acquire()
    monkeypatch.setattr(host_helper, "BUSY", lock)
    monkeypatch.setattr(
        host_helper, "perform", lambda *args: {"local": "failed", "s3": "not_present"}
    )
    job = {"id": str(uuid4()), "status": "queued"}
    host_helper.worker({"action": "delete-backup", "actor": "owner"}, job)
    assert job["status"] == "failed"
