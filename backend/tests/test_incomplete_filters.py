"""One incomplete definition across filtered browsing, totals, export and KPI."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Product
from tests.conftest import Database, login
from tests.test_products import PRODUCTS, create, patch, workbook_rows


def complete(client: TestClient, name: str, **fields: object) -> dict[str, Any]:
    return create(
        client,
        **{
            "name": name,
            "code": "000-m36",
            "supplier": "فروشنده",
            "purchase_price": "0",
            "retail_price": "رایگان",
            "wholesale_price": "0",
            **fields,
        },
    )


@pytest.mark.parametrize("role", ["admin", "super_admin", "developer"])
def test_default_price_definition_matches_dashboard_and_excludes_deleted(
    client: TestClient, db: Database, role: str
) -> None:
    db.make_user("manager", role)
    login(client, "manager")
    complete(client, "کامل")  # Zero, free text and absent dollar price are complete.
    code = complete(client, "بدون کد", code=None)["id"]
    supplier = complete(client, "بدون تأمین", supplier=None)["id"]
    buy = complete(client, "بدون خرید", purchase_price=None)["id"]
    wholesale = complete(client, "بدون عمده", wholesale_price=None)["id"]
    both = complete(client, "دو قیمت", purchase_price=None, wholesale_price=None)["id"]
    gone = complete(client, "حذف شده", purchase_price=None)["id"]
    assert client.delete(f"{PRODUCTS}/{gone}").status_code == 204
    blank = complete(client, "متن خالی قدیمی")["id"]

    async def legacy_empty(session: AsyncSession) -> None:
        await session.execute(
            update(Product)
            .where(Product.id == blank)
            .values(
                purchase_price="", retail_price="", wholesale_price="", code="  ", supplier="  "
            )
        )

    db.run(legacy_empty)
    endpoint = f"{PRODUCTS}/incomplete"
    default = client.get(endpoint).json()
    assert default == client.get(endpoint, params={"reason": "price"}).json()
    assert default["total"] == 3
    assert [row["id"] for row in default["items"]] == [both, wholesale, buy]
    assert client.get("/api/dashboard").json()["incomplete_products"] == default["total"]
    assert {
        row["id"] for row in client.get(endpoint, params={"reason": "code"}).json()["items"]
    } == {code, blank}
    assert {
        row["id"] for row in client.get(endpoint, params={"reason": "supplier"}).json()["items"]
    } == {supplier, blank}
    for reason in ["price", "code", "supplier", "image"]:
        listing = client.get(endpoint, params={"reason": reason}).json()
        rows = workbook_rows(client.get(endpoint + "/export", params={"reason": reason}))
        assert [row[1] for row in rows[1:]] == [row["name"] for row in listing["items"]]
    for path in [endpoint, endpoint + "/export"]:
        assert client.get(path, params={"reason": "unknown"}).status_code == 422


@pytest.mark.parametrize(
    "reason,field", [("price", "wholesale_price"), ("code", "code"), ("supplier", "supplier")]
)
def test_filtered_paging_and_completion(
    client: TestClient, db: Database, reason: str, field: str
) -> None:
    db.make_user("manager", "admin")
    login(client, "manager")
    ids = [complete(client, f"محصول {index}", **{field: None})["id"] for index in range(51)]
    endpoint = f"{PRODUCTS}/incomplete"
    first = client.get(endpoint, params={"reason": reason}).json()
    assert first["total"] == 51 and len(first["items"]) == 50
    assert [row["id"] for row in first["items"]] == list(reversed(ids[1:]))
    second = client.get(endpoint, params={"reason": reason, "cursor": first["next_cursor"]}).json()
    assert second["total"] == 51 and [row["id"] for row in second["items"]] == [ids[0]]
    assert second["next_cursor"] is None
    assert len(workbook_rows(client.get(endpoint + "/export", params={"reason": reason}))) == 52
    assert patch(client, ids[-1], version=1, **{field: "تکمیل شد"}).status_code == 200
    changed = client.get(endpoint, params={"reason": reason}).json()
    assert changed["total"] == 50 and changed["next_cursor"] is None
    assert ids[-1] not in [row["id"] for row in changed["items"]]


def test_filter_and_export_are_not_available_to_staff_or_guest(
    client: TestClient, db: Database
) -> None:
    db.make_user("staff", "staff")
    for signed_in, status in [(False, 401), (True, 403)]:
        if signed_in:
            login(client, "staff")
        for reason in ["price", "code", "supplier", "image"]:
            for path in ["/incomplete", "/incomplete/export"]:
                response = client.get(PRODUCTS + path, params={"reason": reason})
                assert response.status_code == status
                assert "items" not in response.json()
