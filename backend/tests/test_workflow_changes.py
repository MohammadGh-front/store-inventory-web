from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Product, RefreshSession, SecurityEvent
from tests.conftest import Database, device, login
from tests.test_products import create, picture, workbook_rows


@pytest.mark.parametrize("manager", ["super_admin", "developer"])
def test_account_edit_preserves_password_sessions_and_audits_identity(
    client: TestClient, db: Database, manager: str
) -> None:
    db.make_user("manager", manager)
    db.make_user("clerk", "staff")
    original = db.user("clerk")
    login(client, "clerk")
    cookies = device(client)

    async def sessions(session: AsyncSession) -> list[UUID]:
        return list(
            (
                await session.scalars(
                    select(RefreshSession.id).where(RefreshSession.user_id == original.id)
                )
            ).all()
        )

    before = db.run(sessions)
    login(client, "manager")
    response = client.patch(
        f"/api/users/{original.id}",
        json={
            "username": " New.Clerk ",
            "display_name": " نام تازه ",
        },
    )
    assert response.status_code == 200
    assert response.json()["username"] == "New.Clerk"
    assert db.run(sessions) == before
    changed = db.user("new.clerk")
    assert changed.password_hash == original.password_hash
    assert changed.role == original.role and changed.is_active == original.is_active
    assert changed.must_change_password == original.must_change_password

    async def event(session: AsyncSession) -> SecurityEvent | None:
        return await session.scalar(
            select(SecurityEvent).where(SecurityEvent.event_type == "account_updated")
        )

    audit = db.run(event)
    assert audit is not None and audit.user_id == db.user("manager").id
    assert audit.details["target_id"] == original.id
    assert audit.details["changed_fields"] == {
        "username": {"old": "clerk", "new": "New.Clerk"},
        "display_name": {"old": original.display_name, "new": "نام تازه"},
    }
    client.cookies = cookies
    assert client.get("/api/auth/me").json()["username"] == "New.Clerk"
    assert client.post("/api/auth/refresh").status_code == 200
    assert login(client, "new.clerk").status_code == 200
    assert login(client, "clerk").status_code == 401


def test_account_edit_validation_and_protected_targets(client: TestClient, db: Database) -> None:
    for name, role in [
        ("manager", "super_admin"),
        ("otherboss", "super_admin"),
        ("owner", "developer"),
        ("admin", "admin"),
        ("clerk", "staff"),
    ]:
        db.make_user(name, role)
    login(client, "manager")
    target = db.user("clerk").id
    for name in ["manager", "otherboss", "owner"]:
        assert (
            client.patch(
                f"/api/users/{db.user(name).id}", json={"display_name": "تغییر"}
            ).status_code
            == 403
        )
    assert client.patch("/api/users/999999", json={"display_name": "تغییر"}).status_code == 404
    assert client.patch(f"/api/users/{target}", json={"username": " ADMIN "}).status_code == 409
    for body in [
        {},
        {"username": None},
        {"display_name": " "},
        {"username": "@@@"},
        {"role": "admin"},
        {"password": "NewPass123"},
        {"is_active": False},
    ]:
        assert client.patch(f"/api/users/{target}", json=body).status_code == 422
    assert client.patch(f"/api/users/{target}", json={"display_name": "فقط نام"}).status_code == 200
    assert db.user("clerk").display_name == "فقط نام"
    for name in ["admin", "clerk"]:
        login(client, name)
        assert (
            client.patch(f"/api/users/{target}", json={"display_name": "تغییر"}).status_code == 403
        )
    client.cookies.clear()
    assert client.patch(f"/api/users/{target}", json={"display_name": "تغییر"}).status_code == 401


@pytest.mark.parametrize("role", ["admin", "staff"])
def test_sort_matches_catalog_with_paging_search_ties_and_deleted(
    client: TestClient, db: Database, role: str
) -> None:
    db.make_user("boss", "admin")
    db.make_user("clerk", "staff")
    login(client, "boss")
    client.patch("/api/settings", json={"catalog_enabled": True})
    for name in ["ی تست", "پ تست", "ب تست", "الف تست", "علي تست", "علی تست"]:
        create(client, name=name, confirm_duplicate_name=True)
    deleted = create(client, name="آ تست")
    assert client.delete(f"/api/products/{deleted['id']}").status_code == 204
    expected = client.get("/api/public/products", params={"q": "تست"}).json()["items"]
    if role == "staff":
        login(client, "clerk")
    ids: list[int] = []
    cursor = None
    while True:
        page = client.get(
            "/api/products",
            params={
                "q": "تست",
                "sort": "name",
                "limit": 2,
                **({"cursor": cursor} if cursor else {}),
            },
        ).json()
        ids.extend(row["id"] for row in page["items"])
        cursor = page["next_cursor"]
        if not cursor:
            break
    assert ids == [row["id"] for row in expected]
    assert len(set(ids)) == 6 and deleted["id"] not in ids
    recent = client.get("/api/products").json()
    assert recent == client.get("/api/products", params={"sort": "recent"}).json()
    assert [row["id"] for row in recent["items"]] == sorted(ids, reverse=True)
    assert client.get("/api/products", params={"sort": "bad"}).status_code == 422
    assert client.get("/api/products", params={"sort": "name", "cursor": "bad"}).status_code == 422


def test_missing_image_count_export_upload_return_and_kpi(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    db.make_user("clerk", "staff")
    login(client, "boss")
    missing = create(client, name="بدون تصویر")
    blank = create(client, name="تصویر خالی")
    filled = create(client, name="با تصویر")
    deleted = create(client, name="حذف تصویر")

    async def legacy(session: AsyncSession) -> None:
        await session.execute(update(Product).where(Product.id == blank["id"]).values(image="  "))

    db.run(legacy)
    assert (
        client.put(
            f"/api/products/{filled['id']}/image",
            content=picture(20, 20),
            headers={"Content-Type": "image/png"},
        ).status_code
        == 200
    )
    client.delete(f"/api/products/{deleted['id']}")
    endpoint = "/api/products/incomplete"
    before_kpi = client.get("/api/dashboard").json()["incomplete_products"]
    listing = client.get(endpoint, params={"reason": "image", "limit": 1}).json()
    assert listing["total"] == 2 and listing["next_cursor"]
    second = client.get(
        endpoint, params={"reason": "image", "cursor": listing["next_cursor"]}
    ).json()
    assert {row["id"] for row in listing["items"] + second["items"]} == {missing["id"], blank["id"]}
    assert len(workbook_rows(client.get(endpoint + "/export", params={"reason": "image"}))) == 3
    assert (
        client.put(
            f"/api/products/{missing['id']}/image",
            content=picture(20, 20),
            headers={"Content-Type": "image/png"},
        ).status_code
        == 200
    )
    remaining = client.get(endpoint, params={"reason": "image"}).json()
    assert remaining["total"] == 1 and remaining["items"][0]["id"] == blank["id"]
    assert client.get("/api/dashboard").json()["incomplete_products"] == before_kpi
    login(client, "clerk")
    assert client.get(endpoint, params={"reason": "image"}).status_code == 403
