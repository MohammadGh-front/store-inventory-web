"""Owner-requested free-text Code and purchase-only date contract."""

from datetime import date
from io import BytesIO

from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.products import ProductCreate
from app.models import Product, ProductHistory
from tests.conftest import Database, login
from tests.test_products import create, patch, workbook_rows


def test_code_schema_accepts_free_text() -> None:
    assert ProductCreate(name="test", retail_price=1, code="001-آذین/Ab#%").code == "001-آذین/Ab#%"


def test_text_code_round_trip_search_export_and_role_privacy(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    db.make_user("dev", "developer")
    db.make_user("staff", "staff")
    login(client, "boss")
    code = "001-آذین/Ab#%=2+3"
    product = create(client, code=code, supplier="supplier")
    assert product["code"] == code
    assert create(client, name="second", code=code)["code"] == code
    assert len(client.get("/api/products", params={"q": "Ab#%"}).json()["items"]) == 2
    rows = workbook_rows(client.get("/api/products/export", params={"q": "Ab#%"}))
    assert rows[1][2] == code
    login(client, "dev")
    updated = patch(client, product["id"], version=1, code="=SUM(1,2)").json()
    assert updated["code"] == "=SUM(1,2)"
    workbook = load_workbook(BytesIO(client.get("/api/products/export").content))
    sheet = workbook.active
    assert sheet is not None
    formula_code = next(
        cell
        for row in sheet.iter_rows(min_col=3, max_col=3)
        for cell in row
        if cell.value == "=SUM(1,2)"
    )
    assert formula_code.data_type == "s"
    login(client, "staff")
    assert "code" not in client.get(f"/api/products/{product['id']}").json()
    assert client.get("/api/products", params={"q": "SUM"}).json()["items"] == []
    assert patch(client, product["id"], version=2, code="secret").status_code == 403
    assert "SUM" not in client.get(f"/api/products/{product['id']}/history").text
    assert "کد" not in workbook_rows(client.get("/api/products/export"))[0]


def test_only_purchase_date_is_active_and_legacy_dates_are_preserved(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    product = create(
        client,
        purchase_price=20,
        purchase_price_date="1402/01/15",
        retail_price_date="ignored",
        wholesale_price_date="ignored",
    )
    assert "retail_price_date" not in product
    assert "wholesale_price_date" not in product

    async def legacy(session: AsyncSession) -> None:
        row = await session.get(Product, product["id"])
        assert row is not None
        row.retail_price_date = row.wholesale_price_date = date(2020, 1, 1)
        session.add(
            ProductHistory(
                product_id=row.id,
                actor_id=None,
                action="updated",
                field="retail_price_date",
                old_value=None,
                new_value="2020-01-01",
            )
        )

    db.run(legacy)
    changed = patch(
        client,
        product["id"],
        version=1,
        retail_price=30,
        wholesale_price=25,
        retail_price_date="2099/12/01",
        wholesale_price_date=None,
    ).json()
    assert changed["purchase_price_date"] == "1402/01/15"
    assert "retail_price_date" not in changed
    history = client.get(f"/api/products/{product['id']}/history").json()
    assert not any(e["field"] in {"retail_price_date", "wholesale_price_date"} for e in history)

    async def stored(session: AsyncSession) -> None:
        row = (await session.scalars(select(Product))).one()
        assert row.retail_price_date == row.wholesale_price_date == date(2020, 1, 1)
        assert await session.scalar(
            select(ProductHistory.id).where(ProductHistory.field == "retail_price_date")
        )

    db.run(stored)
    headers = workbook_rows(client.get("/api/products/export"))[0]
    assert "تاریخ خرید" in headers
    assert "تاریخ تک" not in headers and "تاریخ عمده" not in headers
