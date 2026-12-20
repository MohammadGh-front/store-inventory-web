"""Text price privacy, transactional Staff budgets and restricted account lifecycle."""

import asyncio
import json
from datetime import UTC, datetime, timedelta
from io import BytesIO
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

import manage
from app.api import products as products_api
from app.core import bale, staff_limits
from app.core.policy import Action, Role, can
from app.models import (
    BaleOutbox,
    Product,
    ProductHistory,
    SecurityEvent,
    StaffProductChangeEvent,
    User,
)
from tests.conftest import PASSWORD, Database, login
from tests.test_products import create, patch, picture


def event_count(db: Database) -> int:
    async def read(session: AsyncSession) -> int:
        return int(
            await session.scalar(select(func.count()).select_from(StaffProductChangeEvent)) or 0
        )

    return db.run(read)


def test_combined_save_failure_rolls_back_all_rows_and_staged_file(
    client: TestClient, db: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    assert (
        client.patch(
            "/api/settings",
            json={
                "bale_enabled": True,
                "bale_bot_token": "123:fake-secret",
                "bale_chat_id": "test-chat",
            },
        ).status_code
        == 200
    )
    db.make_user("staff")
    login(client, "staff")
    before = set(Path(db.settings.media_dir).glob("*"))
    original = products_api._set_image

    async def fail_after_image(*args: object, **kwargs: object) -> None:
        # This wrapper is injected only after the normal image/history/outbox changes.
        await original(*args, **kwargs)  # type: ignore[arg-type]
        raise RuntimeError("injected pre-commit failure")

    monkeypatch.setattr(products_api, "_set_image", fail_after_image)
    payload = json.dumps({"fields": {"name": "failed-image-save", "retail_price": "free text"}})
    with pytest.raises(RuntimeError, match="injected pre-commit"):
        client.post(
            "/api/products/save",
            data={"payload": payload},
            files={"image": ("a.png", picture(10, 10), "image/png")},
        )

    async def counts(session: AsyncSession) -> list[int]:
        return [
            int(await session.scalar(select(func.count()).select_from(table)) or 0)
            for table in (Product, ProductHistory, BaleOutbox, StaffProductChangeEvent)
        ]

    assert db.run(counts) == [0, 0, 0, 0]
    assert set(Path(db.settings.media_dir).glob("*")) == before


def test_uncertain_commit_keeps_the_committed_image(
    client: TestClient, db: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    db.make_user("staff")
    login(client, "staff")
    original = AsyncSession.commit

    async def lost_ack(session: AsyncSession) -> None:
        await original(session)
        raise RuntimeError("injected lost commit acknowledgement")

    payload = json.dumps({"fields": {"name": "committed-image", "retail_price": "تماس"}})
    with monkeypatch.context() as context:
        context.setattr(AsyncSession, "commit", lost_ack)
        with pytest.raises(RuntimeError, match="injected lost commit"):
            client.post(
                "/api/products/save",
                data={"payload": payload},
                files={"image": ("a.png", picture(10, 10), "image/png")},
            )

    async def image(session: AsyncSession) -> str:
        return str(await session.scalar(select(Product.image)))

    assert (Path(db.settings.media_dir) / db.run(image)).is_file()
    assert event_count(db) == 1


def test_old_image_cleanup_failure_does_not_fail_committed_save(
    client: TestClient, db: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    db.make_user("staff")
    login(client, "staff")
    payload = json.dumps({"fields": {"name": "old-image", "retail_price": "1"}})
    first = client.post(
        "/api/products/save",
        data={"payload": payload},
        files={"image": ("a.png", picture(10, 10), "image/png")},
    ).json()

    def fail_cleanup(_: str, __: Path) -> None:
        raise OSError("injected cleanup failure")

    monkeypatch.setattr(products_api, "remove_image", fail_cleanup)
    changed = json.dumps({"product_id": first["id"], "fields": {"version": 1, "name": "new-image"}})
    saved = client.post(
        "/api/products/save",
        data={"payload": changed},
        files={"image": ("b.png", picture(11, 11), "image/png")},
    )
    assert saved.status_code == 200
    assert saved.json()["image"] != first["image"]
    assert client.get(saved.json()["image"]).status_code == 200
    assert event_count(db) == 2


def test_atomic_form_and_standalone_images_count_once_and_failures_roll_back(
    client: TestClient, db: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    db.make_user("staff")
    login(client, "staff")
    monkeypatch.setattr(db.settings, "staff_daily_product_change_limit", 4)
    fields = {"name": "atomic", "retail_price": "تماس بگیرید"}
    payload = json.dumps({"fields": fields})
    failed = client.post(
        "/api/products/save",
        data={"payload": payload},
        files={"image": ("bad.png", b"not an image", "image/png")},
    )
    assert failed.status_code == 422
    assert event_count(db) == 0
    assert client.get("/api/products").json()["items"] == []
    saved = client.post(
        "/api/products/save",
        data={"payload": payload},
        files={"image": ("valid.png", picture(20, 20), "image/png")},
    )
    assert saved.status_code == 200, saved.text
    product = saved.json()
    assert product["image"] and product["retail_price"] == "تماس بگیرید"
    assert event_count(db) == 1
    edit = json.dumps(
        {
            "product_id": product["id"],
            "fields": {"version": 1, "name": "edited"},
            "remove_image": True,
        }
    )
    assert client.post("/api/products/save", data={"payload": edit}).status_code == 200
    assert event_count(db) == 2
    image_path = f"/api/products/{product['id']}/image"
    assert (
        client.put(image_path, content=b"bad", headers={"Content-Type": "image/png"}).status_code
        == 422
    )
    assert event_count(db) == 2
    assert (
        client.put(
            image_path, content=picture(20, 20), headers={"Content-Type": "image/png"}
        ).status_code
        == 200
    )
    assert event_count(db) == 3
    assert client.delete(image_path).status_code == 200
    assert event_count(db) == 4
    assert (
        client.put(
            image_path, content=picture(20, 20), headers={"Content-Type": "image/png"}
        ).status_code
        == 429
    )
    assert event_count(db) == 4


def test_staff_thirty_combined_successes_failures_and_next_tehran_day(
    client: TestClient, db: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    db.make_user("staff")
    login(client, "staff")
    moment = datetime(2026, 12, 19, 20, 29, tzinfo=UTC)  # 23:59 Tehran
    monkeypatch.setattr(staff_limits, "now_utc", lambda: moment)
    product = create(client)
    assert patch(client, product["id"], version=999, name="invalid").status_code == 409
    assert patch(client, product["id"], version=1, dollar_price="secret").status_code == 403
    assert client.post("/api/products", json={"name": "failed"}).status_code == 422
    assert event_count(db) == 1
    for version in range(1, 29):
        assert (
            patch(
                client, product["id"], version=version, retail_price=f"قیمت {version}"
            ).status_code
            == 200
        )
    assert client.delete(f"/api/products/{product['id']}").status_code == 204
    assert event_count(db) == 30
    denied = client.post("/api/products", json={"name": "blocked", "retail_price": "تماس"})
    assert denied.status_code == 429
    assert denied.json()["detail"]["limit"] == 30
    assert "۳۰" in denied.json()["detail"]["message"]
    assert event_count(db) == 30
    moment += timedelta(minutes=2)
    assert create(client, name="new day")["retail_price"] == "52000"
    assert event_count(db) == 31


@pytest.mark.parametrize("role", ["admin", "super_admin", "developer"])
def test_privileged_roles_are_unlimited(
    client: TestClient, db: Database, role: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(db.settings, "staff_daily_product_change_limit", 1)
    db.make_user("privileged", role)
    login(client, "privileged")
    product = create(client)
    for _ in range(3):
        # Successful no-op saves also count for Staff; privileged saves never count.
        assert patch(client, product["id"], version=1).status_code == 200
    assert event_count(db) == 0


def test_staff_budget_is_atomic_per_user_under_concurrency(
    db: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    db.make_user("staff")
    db.make_user("other")
    monkeypatch.setattr(db.settings, "staff_daily_product_change_limit", 3)
    user, other = db.user("staff"), db.user("other")

    async def exercise() -> None:
        engine = create_async_engine(db.settings.database_url, poolclass=NullPool)
        factory = async_sessionmaker(engine, expire_on_commit=False)

        async def change() -> bool:
            async with factory() as session:
                try:
                    await staff_limits.claim_change(session, user, db.settings, "updated")
                    await asyncio.sleep(0.01)
                    await session.commit()
                    return True
                except Exception as error:
                    assert getattr(error, "status_code", None) == 429
                    await session.rollback()
                    return False

        try:
            assert sum(await asyncio.gather(*[change() for _ in range(10)])) == 3
            async with factory() as session:
                await staff_limits.claim_change(session, other, db.settings, "created")
                await session.commit()
        finally:
            await engine.dispose()

    asyncio.run(exercise())
    assert event_count(db) == 4


@pytest.mark.parametrize("role", ["admin", "super_admin", "developer"])
def test_text_prices_and_dollar_privacy_every_surface(
    client: TestClient, db: Database, role: str
) -> None:
    db.make_user("boss", role)
    db.make_user("staff")
    login(client, "boss")
    assert client.patch("/api/settings", json={"catalog_enabled": True}).status_code == 200
    product = create(
        client,
        purchase_price="  قیمت با توافق ☎  ",
        retail_price="  تماس بگیرید  ",
        wholesale_price="=SUM(1,2)",
        dollar_price=" $SecretDollar! ",
    )
    assert product["purchase_price"] == "قیمت با توافق ☎"
    assert product["retail_price"] == "تماس بگیرید"
    assert product["dollar_price"] == "$SecretDollar!"
    assert "dollar_price" not in client.get("/api/products").json()["items"][0]
    assert client.get("/api/products", params={"q": "تماس"}).json()["items"]
    changed = patch(client, product["id"], version=1, dollar_price="changed-dollar").json()
    assert changed["dollar_price"] == "changed-dollar"
    assert "changed-dollar" in client.get(f"/api/products/{product['id']}/history").text
    numeric = create(client, name="numeric", retail_price="۰۰۶۸٬۰۰۰")
    assert (
        client.get("/api/products", params={"q": "68,000"}).json()["items"][0]["id"]
        == numeric["id"]
    )
    assert (
        client.get("/api/products", params={"q": "۶۸ ۰۰۰"}).json()["items"][0]["id"]
        == numeric["id"]
    )
    for account in ("boss", "staff"):
        login(client, account)
        workbook = load_workbook(BytesIO(client.get("/api/products/export").content))
        sheet = workbook.active
        assert sheet is not None
        literal = next(cell for row in sheet for cell in row if cell.value == "=SUM(1,2)")
        assert literal.data_type == "s"
        if account == "staff":
            assert "قیمت دلاری" not in [cell.value for cell in sheet[1]]
    assert "dollar_price" not in client.get(f"/api/products/{product['id']}").json()
    assert "dollar_price" not in client.get(f"/api/products/{product['id']}/history").text
    assert client.get("/api/products", params={"q": "changed-dollar"}).json()["items"] == []
    assert patch(client, product["id"], version=2, dollar_price="forbidden").status_code == 403
    public = client.get("/api/public/products").json()["items"]
    assert all(
        set(row) == {"id", "name", "image", "retail_price", "wholesale_price"} for row in public
    )


def test_bale_uses_text_prices_without_disclosing_dollar_price() -> None:
    actor = User(username="boss", display_name="مدیر", role="super_admin")
    product = Product(name="محصول", retail_price="قیمت توافقی ☎", dollar_price="PRIVATE-DOLLAR")
    message = bale._product_message("product_created", actor, product, [])
    assert message and "قیمت توافقی ☎" in message and "PRIVATE-DOLLAR" not in message
    assert (
        bale._product_message(
            "product_updated", actor, product, [("dollar_price", None, "PRIVATE-DOLLAR")]
        )
        is None
    )


def test_cli_preserves_audited_accounts_and_can_delete_unused_web_accounts(
    client: TestClient, db: Database
) -> None:
    db.make_user("manager", "super_admin")
    login(client, "manager")
    body = {
        "username": "unused",
        "display_name": "بدون سابقه",
        "role": "staff",
        "password": PASSWORD,
        "password_confirmation": PASSWORD,
    }
    assert client.post("/api/users", json=body).status_code == 201
    assert db.run(lambda session: manage.delete_user(session, "unused")) == "Deleted 'unused'."
    with pytest.raises(manage.CommandError, match="audit records"):
        db.run(lambda session: manage.delete_user(session, "manager"))
    assert db.user("manager").is_active


@pytest.mark.parametrize("manager", ["super_admin", "developer"])
def test_account_management_creation_password_policy_and_safe_deletion(
    client: TestClient, db: Database, manager: str
) -> None:
    db.make_user("manager", manager)
    login(client, "manager")
    body = {
        "username": "newstaff",
        "display_name": "کاربر جدید",
        "role": "staff",
        "password": PASSWORD,
        "password_confirmation": PASSWORD,
    }
    weak = client.post(
        "/api/users", json=body | {"password": "weak", "password_confirmation": "weak"}
    )
    assert weak.status_code == 422 and "weak" not in weak.text.replace("weak_password", "")
    assert (
        client.post("/api/users", json=body | {"password_confirmation": "different"}).status_code
        == 422
    )
    for forbidden in ("super_admin", "developer"):
        assert client.post("/api/users", json=body | {"role": forbidden}).status_code == 422
    account = client.post("/api/users", json=body).json()
    assert account["role"] == "staff"
    assert "password" not in str(account)
    assert db.user("newstaff").must_change_password
    assert db.user("newstaff").password_hash != PASSWORD
    assert client.post("/api/users", json=body | {"username": "NEWSTAFF"}).status_code == 409
    assert (
        client.request(
            "DELETE", f"/api/users/{account['id']}", json={"confirmed": False}
        ).status_code
        == 422
    )
    assert (
        client.request("DELETE", f"/api/users/{account['id']}", json={"confirmed": True}).json()[
            "outcome"
        ]
        == "deleted"
    )
    admin = client.post("/api/users", json=body | {"username": "newadmin", "role": "admin"}).json()
    response = login(client, "newadmin")
    assert response.json()["must_change_password"]
    assert client.get("/api/products").status_code == 403
    login(client, "manager")
    result = client.request("DELETE", f"/api/users/{admin['id']}", json={"confirmed": True})
    assert result.json()["outcome"] == "deactivated"
    assert not db.user("newadmin").is_active
    db.make_user("protected-dev", "developer")
    db.make_user("protected-super", "super_admin")
    for target in (db.user("manager"), db.user("protected-dev"), db.user("protected-super")):
        assert (
            client.request(
                "DELETE", f"/api/users/{target.id}", json={"confirmed": True}
            ).status_code
            == 403
        )

    async def audit(session: AsyncSession) -> list[SecurityEvent]:
        return list(
            await session.scalars(
                select(SecurityEvent).where(SecurityEvent.event_type.like("account_%"))
            )
        )

    entries = db.run(audit)
    assert {event.event_type for event in entries} >= {
        "account_created",
        "account_deleted",
        "account_deactivated",
    }
    assert all(PASSWORD not in str(event.details) for event in entries)
    assert all(event.username == "manager" for event in entries)


@pytest.mark.parametrize("role", ["admin", "staff"])
def test_ordinary_accounts_cannot_manage_users(client: TestClient, db: Database, role: str) -> None:
    db.make_user("ordinary", role)
    login(client, "ordinary")
    assert client.get("/api/users").status_code == 403
    assert client.post("/api/users", json={}).status_code == 403
    assert client.request("DELETE", "/api/users/1", json={"confirmed": True}).status_code == 403
    assert not can(Role(role), Action.ACCOUNT_MANAGE)
    assert not can(Role.SUPER_ADMIN, Action.DEVELOPER_MANAGE)
    assert not can(Role.SUPER_ADMIN, Action.BACKUP_MANAGE)
