import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import config
from app.core.catalog_contacts import Contacts
from app.core.config import Settings
from app.models import SecurityEvent
from tests.conftest import Database, login
from tests.test_products import PRODUCTS, SECRET_CODE, SECRET_SUPPLIER, create, error_code

SETTINGS = "/api/settings"
CATALOG = "/api/public/products"


def switch_catalog_on(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    assert client.patch(SETTINGS, json={"catalog_enabled": True}).status_code == 200


def test_public_address_setting_is_checked() -> None:
    def address(value: str) -> str:
        return Settings(
            postgres_user="u",
            postgres_password=SecretStr("p"),
            postgres_db="d",
            public_app_url=value,
        ).public_app_url

    assert address("") == ""
    assert address(" https://shop.example/ ") == "https://shop.example"
    assert address("http://192.168.1.10:5173") == "http://192.168.1.10:5173"
    for bad in ("shop.example", "ftp://shop.example", "https://", "https://shop.example/?a=1"):
        with pytest.raises(ValidationError):
            address(bad)


def test_only_the_admin_reads_and_changes_settings(
    client: TestClient, db: Database, application: FastAPI
) -> None:
    db.make_user("boss", "admin")
    db.make_user("ali", "staff")
    on = {"catalog_enabled": True}
    assert client.get(SETTINGS).status_code == 401
    assert client.patch(SETTINGS, json=on).status_code == 401
    login(client, "ali")
    assert client.get(SETTINGS).status_code == 403
    assert client.patch(SETTINGS, json=on).status_code == 403

    login(client, "boss")
    # Hidden on a fresh install (D163), no QR address until the Developer sets one (D169),
    # and Bale unconfigured (P7 Q&A batch) - all defaults for a database with no settings rows.
    unset = {
        "hide_purchase_price_from_staff": False,
        "staff_editing_locked": False,
        "staff_daily_limit": db.settings.staff_daily_product_change_limit,
        "catalog_contacts": Contacts().model_dump(),
        "catalog_enabled": False,
        "catalog_url": None,
        "bale_enabled": False,
        "bale_bot_token": "",
        "bale_chat_id": "",
    }
    assert client.get(SETTINGS).json() == unset
    assert client.patch(SETTINGS, json=on).json()["catalog_enabled"] is True
    assert client.patch(SETTINGS, json=on).status_code == 200  # no change, no second log line
    assert client.patch(SETTINGS, json={"catalog_enabled": False}).json() == unset
    # Each section saves its own fields only (D175-style partial update); an empty body
    # changes nothing, since every field is optional now that Bale has its own section.
    assert client.patch(SETTINGS, json={}).json() == unset
    for bad in ({"catalog_enabled": "yes"}, {"catalog_enabled": True, "catalog_url": "x"}):
        assert client.patch(SETTINGS, json=bad).status_code == 422

    async def events(session: AsyncSession) -> list[tuple[str, str]]:
        rows = await session.execute(
            select(SecurityEvent.event_type, SecurityEvent.username)
            .where(SecurityEvent.event_type.like("catalog%"))
            .order_by(SecurityEvent.id)
        )
        return [(kind, name) for kind, name in rows]

    assert db.run(events) == [("catalog_enabled", "boss"), ("catalog_disabled", "boss")]

    with_address = db.settings.model_copy(update={"public_app_url": "https://shop.example"})
    application.dependency_overrides[config.get_settings] = lambda: with_address
    assert client.get(SETTINGS).json()["catalog_url"] == "https://shop.example/catalog"


def test_the_catalog_is_hidden_until_the_admin_switches_it_on(
    client: TestClient, db: Database
) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    create(client)
    client.cookies.clear()

    hidden = client.get(CATALOG)
    assert hidden.status_code == 404
    assert error_code(hidden) == "catalog_unavailable"
    assert "items" not in hidden.text

    switch_catalog_on(client, db)
    client.cookies.clear()
    assert len(client.get(CATALOG).json()["items"]) == 1

    login(client, "boss")
    assert client.patch(SETTINGS, json={"catalog_enabled": False}).status_code == 200
    client.cookies.clear()
    assert client.get(CATALOG).status_code == 404


def test_the_catalog_returns_only_public_fields_in_persian_alphabetical_order(
    client: TestClient, db: Database
) -> None:
    switch_catalog_on(client, db)
    for name in ("ماست", "یخ", "پنیر", "آب", "گوشت", "برنج", "چای"):
        create(client, name=name)
    milk = create(
        client,
        name="شیر",
        code=SECRET_CODE,
        supplier=SECRET_SUPPLIER,
        purchase_price=41234,
        retail_price=52000,
        wholesale_price=48000,
    )
    gone = create(client, name="حذف‌شده")
    assert client.delete(f"{PRODUCTS}/{gone['id']}").status_code == 204
    client.cookies.clear()  # a visitor with no login

    response = client.get(CATALOG)
    assert response.status_code == 200
    items = response.json()["items"]
    # «پ», «چ» and «گ» take their Persian places, not the end of the Arabic letters.
    in_order = ["آب", "برنج", "پنیر", "چای", "شیر", "گوشت", "ماست", "یخ"]
    assert [item["name"] for item in items] == in_order
    assert items[4] == {
        "id": milk["id"],
        "name": "شیر",
        "image": None,
        "retail_price": "52000",
        "wholesale_price": "48000",
    }
    assert items[0]["wholesale_price"] is None
    for secret in (str(SECRET_CODE), SECRET_SUPPLIER, "41234", "purchase", "date", "version"):
        assert secret not in response.text

    def found(q: str) -> list[str]:
        return [item["name"] for item in client.get(CATALOG, params={"q": q}).json()["items"]]

    assert found("شیر شیر") == ["شیر"]
    assert found("48000 شیر") == ["شیر"]
    # A guest search never reaches Code, Supplier, or the purchase price.
    for q in (str(SECRET_CODE), SECRET_SUPPLIER, "41234"):
        assert found(q + " شیر") == [], q

    first = client.get(CATALOG, params={"limit": 3}).json()
    second = client.get(CATALOG, params={"limit": 3, "cursor": first["next_cursor"]}).json()
    third = client.get(CATALOG, params={"limit": 3, "cursor": second["next_cursor"]}).json()
    paged = [item["name"] for page in (first, second, third) for item in page["items"]]
    assert paged == in_order
    assert third["next_cursor"] is None

    for bad in ("nonsense", "|آب", "99999999999999999999|آب", "۱|آب"):
        assert error_code(client.get(CATALOG, params={"cursor": bad})) == "invalid_cursor", bad
    assert client.get(CATALOG, params={"limit": 101}).status_code == 422


def test_a_cursor_with_an_impossible_id_is_refused(client: TestClient, db: Database) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    cursor = f"{create(client)['updated_at']}|99999999999999999999"
    assert error_code(client.get(PRODUCTS, params={"cursor": cursor})) == "invalid_cursor"
