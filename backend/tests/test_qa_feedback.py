from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import get_settings
from tests.conftest import Database, login
from tests.test_catalog import CATALOG, switch_catalog_on
from tests.test_products import PRODUCTS, create, workbook_rows


def test_search_requires_two_words_for_api_catalog_and_export(
    client: TestClient, db: Database
) -> None:
    switch_catalog_on(client, db)
    create(client, name="شیر کم‌چرب", retail_price=52000)
    for query in ("شیر", "کم‌چرب", "۵۲۰۰۰", "\u200fشیر\u200f"):
        for endpoint in (PRODUCTS, CATALOG):
            body = client.get(endpoint, params={"q": query}).json()
            assert body["items"] == []
            assert body["next_cursor"] is None
        assert len(workbook_rows(client.get(f"{PRODUCTS}/export", params={"q": query}))) == 1
    for endpoint in (PRODUCTS, CATALOG):
        assert len(client.get(endpoint).json()["items"]) == 1
        assert len(client.get(endpoint, params={"q": "شير\tكم‌چرب"}).json()["items"]) == 1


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
