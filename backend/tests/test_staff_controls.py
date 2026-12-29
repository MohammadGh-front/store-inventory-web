"""Product optionality, mutable Staff access and transactional daily budgets."""

from datetime import UTC, datetime, timedelta
from io import BytesIO
from typing import Any

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import staff_limits
from tests.conftest import Database, login


def test_name_only_and_nullable_retail(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    response = client.post("/api/products", json={"name": "فقط نام"})
    assert response.status_code == 201, response.text
    product = response.json()
    assert product["retail_price"] is None
    changed = client.patch(
        f"/api/products/{product['id']}",
        json={"version": product["version"], "retail_price": "500"},
    ).json()
    response = client.patch(
        f"/api/products/{product['id']}",
        json={"version": changed["version"], "retail_price": None},
    )
    assert response.status_code == 200 and response.json()["retail_price"] is None


def test_daily_lock_reset_unlimited_and_rollover(
    client: TestClient, db: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    db.make_user("boss", "admin")
    db.make_user("worker")
    db.make_user("other")
    now = datetime(2026, 12, 29, 19, 0, tzinfo=UTC)
    monkeypatch.setattr(staff_limits, "now_utc", lambda: now)
    login(client, "boss")
    assert client.patch("/api/settings", json={"staff_daily_limit": 1}).status_code == 200
    login(client, "worker")
    assert client.post("/api/products", json={"name": "اول"}).status_code == 201
    exhausted = client.post("/api/products", json={"name": "دوم"})
    assert exhausted.status_code == 403 and exhausted.json()["detail"]["message"]
    assert client.patch("/api/settings", json={"staff_editing_locked": False}).status_code == 403
    login(client, "other")
    assert client.post("/api/products", json={"name": "دیگری"}).status_code == 201
    login(client, "boss")
    staff = client.get("/api/settings/staff").json()["items"]
    worker = next(row for row in staff if row["id"] == db.user("worker").id)
    assert worker["used"] == 1 and worker["remaining"] == 0
    assert client.post(f"/api/settings/staff/{worker['id']}/reset").status_code == 200
    login(client, "worker")
    assert client.post("/api/products", json={"name": "بعد ریست"}).status_code == 201
    now += timedelta(hours=2)  # Tehran midnight is 20:30 UTC, not UTC midnight.
    assert client.post("/api/products", json={"name": "روز بعد"}).status_code == 201
    login(client, "boss")
    assert (
        client.patch(
            "/api/settings", json={"staff_editing_locked": True, "staff_daily_limit": None}
        ).status_code
        == 200
    )
    assert client.post("/api/products", json={"name": "مدیر"}).status_code == 201
    login(client, "worker")
    assert client.post("/api/products", json={"name": "قفل"}).status_code == 423
    login(client, "boss")
    assert client.patch("/api/settings", json={"staff_editing_locked": False}).status_code == 200
    login(client, "worker")
    for index in range(3):
        assert client.post("/api/products", json={"name": f"نامحدود {index}"}).status_code == 201


def test_purchase_concealment_all_reads_writes_search_export(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    db.make_user("worker")
    login(client, "boss")
    product = client.post(
        "/api/products",
        json={"name": "محصول", "retail_price": "100", "purchase_price": "secretbuy"},
    ).json()
    assert (
        client.patch("/api/settings", json={"hide_purchase_price_from_staff": True}).status_code
        == 200
    )
    login(client, "worker")
    assert "purchase_price" in client.get("/api/auth/me").json()["hidden_fields"]
    for item in [
        client.get(f"/api/products/{product['id']}").json(),
        *client.get("/api/products").json()["items"],
    ]:
        assert (
            not {"purchase_price", "purchase_price_date", "code", "supplier", "dollar_price"}
            & item.keys()
        )
    assert client.get("/api/products?q=secretbuy").json()["items"] == []
    denied = client.patch(
        f"/api/products/{product['id']}",
        json={"version": product["version"], "purchase_price": "hack"},
    )
    assert denied.status_code == 403
    sheet = load_workbook(BytesIO(client.get("/api/products/export").content)).active
    assert sheet is not None
    headers = list(sheet.values)[0]
    assert "قیمت خرید" not in headers and "تاریخ خرید" not in headers
    history = client.get(f"/api/products/{product['id']}/history").json()
    assert all(row["field"] not in {"purchase_price", "purchase_price_date"} for row in history)


def test_catalog_contacts_are_validated_public_and_not_operational_settings(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    assert (
        client.patch(
            "/api/settings",
            json={
                "catalog_enabled": True,
                "catalog_contacts": {
                    "title": "فروشگاه تازه",
                    "address": "نشانی تازه",
                    "phones": ["۰۲۱-۱۲۳۴۵۶۷۸"],
                },
            },
        ).status_code
        == 200
    )
    result = client.get("/api/public/products").json()
    assert result["contacts"]["title"] == "فروشگاه تازه"
    assert set(result["contacts"]) == {
        "title",
        "store_title",
        "description",
        "address",
        "phones",
        "instagram_url",
        "bale_url",
    }
    assert (
        client.patch(
            "/api/settings", json={"catalog_contacts": {"bale_url": "javascript:alert(1)"}}
        ).status_code
        == 422
    )


def test_purchase_hidden_from_queued_bale_even_after_policy_changes(
    client: TestClient, db: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    from sqlalchemy import select

    from app.models import BaleOutbox

    db.make_user("boss", "admin")
    login(client, "boss")
    assert (
        client.patch(
            "/api/settings",
            json={"bale_enabled": True, "bale_bot_token": "test-token", "bale_chat_id": "123"},
        ).status_code
        == 200
    )
    product = client.post(
        "/api/products",
        json={"name": "برای بله", "retail_price": "10", "purchase_price": "private-old"},
    ).json()
    assert (
        client.patch(
            f"/api/products/{product['id']}",
            json={
                "version": product["version"],
                "purchase_price": "private-new",
                "retail_price": "20",
            },
        ).status_code
        == 200
    )

    async def queued(session: AsyncSession) -> dict[str, Any]:
        return (
            (
                await session.scalars(
                    select(BaleOutbox).where(BaleOutbox.event_type == "product_updated")
                )
            )
            .one()
            .payload
        )

    payload = db.run(queued)
    assert "private-new" in payload["text"]
    assert (
        "private-new" not in payload["public_text"] and "private-old" not in payload["public_text"]
    )
    assert (
        client.patch("/api/settings", json={"hide_purchase_price_from_staff": True}).status_code
        == 200
    )
    sent: list[str] = []

    async def legacy(session: AsyncSession) -> None:
        session.add(
            BaleOutbox(
                event_type="product_updated",
                payload={"text": "legacy-private"},
                priority=2,
                status="pending",
            )
        )

    db.run(legacy)

    async def send(token: str, chat_id: str, message: str) -> None:
        sent.append(message)

    from app.core import bale

    monkeypatch.setattr(bale, "_send", send)
    db.run(lambda session: bale.run_outbox_tick(session, db.settings))
    assert sent and all(
        "private-new" not in text and "private-old" not in text and "legacy-private" not in text
        for text in sent
    )


@pytest.mark.parametrize("role", ["admin", "super_admin", "developer"])
def test_locked_staff_cannot_bypass_and_privileged_roles_unaffected(
    client: TestClient, db: Database, role: str
) -> None:
    from sqlalchemy import select

    from app.models import SecurityEvent

    db.make_user("manager", role)
    db.make_user("worker")
    login(client, "manager")
    product = client.post("/api/products", json={"name": "اصل"}).json()
    assert (
        client.patch(
            "/api/settings", json={"staff_editing_locked": True, "staff_daily_limit": 2}
        ).status_code
        == 200
    )
    assert client.post(f"/api/settings/staff/{db.user('worker').id}/reset").status_code == 200
    login(client, "worker")
    for method, path, body in [
        ("post", "/api/products", {"name": "تازه"}),
        (
            "patch",
            f"/api/products/{product['id']}",
            {"version": product["version"], "name": "ویرایش"},
        ),
    ]:
        assert getattr(client, method)(path, json=body).status_code == 423
    assert client.delete(f"/api/products/{product['id']}").status_code == 423
    assert client.put(f"/api/products/{product['id']}/image", content=b"fake").status_code == 423
    assert client.delete(f"/api/products/{product['id']}/image").status_code == 423
    assert client.post(f"/api/settings/staff/{db.user('worker').id}/reset").status_code == 403
    assert client.get("/api/settings/staff").status_code == 403
    assert client.get(f"/api/products/{product['id']}").status_code == 200
    login(client, "manager")
    assert (
        client.patch(
            f"/api/products/{product['id']}",
            json={"version": product["version"], "purchase_price": "manager-only"},
        ).status_code
        == 200
    )
    assert client.post("/api/products", json={"name": "مجاز"}).status_code == 201
    assert client.patch("/api/settings", json={"staff_editing_locked": False}).status_code == 200

    async def audit(session: AsyncSession) -> list[str]:
        return list(await session.scalars(select(SecurityEvent.event_type)))

    events = db.run(audit)
    assert events.count("staff_policy_changed") == 2
    assert "staff_limit_changed" in events and "staff_counter_reset" in events
