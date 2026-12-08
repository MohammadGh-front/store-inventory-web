from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import get_settings
from tests.conftest import Database, login
from tests.test_catalog import CATALOG, switch_catalog_on
from tests.test_products import PRODUCTS, create, workbook_rows


def test_one_word_partial_and_multi_word_search_for_api_catalog_and_export(
    client: TestClient, db: Database
) -> None:
    """D208: one partial word must match; several words must all match (D21)."""
    switch_catalog_on(client, db)
    create(client, name="عسلی", retail_price=10000)
    create(client, name="شیر کم چرب", retail_price=52000)
    create(client, name="شیر پرچرب", retail_price=48000)
    cases = {
        "عس": {"عسلی"},
        "‏عس‏": {"عسلی"},
        "شیر": {"شیر کم چرب", "شیر پرچرب"},
        "شیر کم": {"شیر کم چرب"},
        "شير\tكم": {"شیر کم چرب"},  # Arabic letter forms and a tab
        "کم‌چرب": {"شیر کم چرب"},  # ZWNJ and spaces are ignored (D151)
        "۵۲۰۰۰": {"شیر کم چرب"},  # exact price (D152)
        "شیر عس": set(),
    }
    for query, expected in cases.items():
        for endpoint in (PRODUCTS, CATALOG):
            items = client.get(endpoint, params={"q": query}).json()["items"]
            assert {item["name"] for item in items} == expected, (endpoint, query)
        rows = workbook_rows(client.get(f"{PRODUCTS}/export", params={"q": query}))
        assert len(rows) == 1 + len(expected), query  # header row plus matches
    for endpoint in (PRODUCTS, CATALOG):
        assert len(client.get(endpoint).json()["items"]) == 3


def test_local_http_cookies_and_repeated_refresh_are_stable(
    client: TestClient, db: Database, application: FastAPI
) -> None:
    settings = db.settings.model_copy(update={"cookie_secure": False})
    application.dependency_overrides[get_settings] = lambda: settings
    db.make_user("phone", "staff")
    response = client.post("/api/auth/login", json={"username": "phone", "password": "Passw0rd"})
    assert response.status_code == 200
    cookies = response.headers.get_list("set-cookie")
    assert len(cookies) == 2
    for cookie in cookies:
        assert "HttpOnly" in cookie and "SameSite=lax" in cookie
        assert "Secure" not in cookie and "Domain=" not in cookie
    refresh = client.cookies.get("refresh_token")
    for _ in range(3):
        client.cookies.delete("access_token")
        assert client.post("/api/auth/refresh").status_code == 200
        assert client.cookies.get("refresh_token") == refresh
        assert client.get("/api/auth/me").status_code == 200


def test_strict_cookie_policy_remains_an_explicit_option(
    client: TestClient, db: Database, application: FastAPI
) -> None:
    application.dependency_overrides[get_settings] = lambda: db.settings.model_copy(
        update={"cookie_samesite": "strict"}
    )
    db.make_user("strict", "staff")
    response = login(client, "strict")
    for cookie in response.headers.get_list("set-cookie"):
        assert "SameSite=strict" in cookie and "Secure" in cookie
