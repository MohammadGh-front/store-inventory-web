from collections.abc import Awaitable, Callable

import httpx
import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

import manage
from app.api.deps import ACCESS_COOKIE, REFRESH_COOKIE
from app.main import CSRF_HEADER
from app.models import SecurityEvent
from tests.conftest import ORIGIN, PASSWORD, Database, device, login

NEW_PASSWORD = "Newpass123"
ME = "/api/auth/me"


def test_login_sets_protected_cookies_and_returns_the_account(
    client: TestClient, db: Database
) -> None:
    db.make_user("Ali", "staff", must_change=True)

    response = login(client, "ali")

    assert response.status_code == 200
    assert response.json() == {
        "username": "Ali",
        "display_name": "نام Ali",
        "role": "staff",
        "must_change_password": True,
        "permissions": sorted(
            [
                "catalog:read",
                "history:read",
                "product:delete",
                "product:export",
                "product:read",
                "product:write",
            ]
        ),
        "hidden_fields": ["code", "dollar_price", "supplier"],
    }
    cookies = response.headers.get_list("set-cookie")
    assert len(cookies) == 2
    for cookie in cookies:
        assert "HttpOnly" in cookie
        assert "Secure" in cookie
        assert "SameSite=lax" in cookie
    assert PASSWORD not in response.text
    assert "password_hash" not in response.text
    assert client.get(ME).json()["username"] == "Ali"


def test_wrong_password_and_unknown_user_look_the_same(client: TestClient, db: Database) -> None:
    db.make_user("ali")
    db.make_user("gone")
    db.run(lambda session: manage.set_active(session, "gone", False))

    responses = [
        login(client, "ali", "Wrong-pass1"),
        login(client, "nobody"),
        login(client, "gone"),
    ]

    for response in responses:
        assert response.status_code == 401
        assert response.json() == {"detail": {"code": "invalid_credentials"}}
        assert "set-cookie" not in response.headers


def test_lockout_after_five_wrong_passwords_and_cli_unlock(
    client: TestClient, db: Database
) -> None:
    db.make_user("ali")

    for _ in range(4):
        assert login(client, "ali", "Wrong-pass1").status_code == 401
    locking = login(client, "ali", "Wrong-pass1")
    assert locking.status_code == 423
    assert locking.json() == {"detail": {"code": "account_locked", "retry_after_minutes": 15}}

    # The whole account is locked: even the right password is refused (D123).
    blocked = login(client, "ali")
    assert blocked.status_code == 423
    assert blocked.json()["detail"]["retry_after_minutes"] == 15

    db.run(lambda session: manage.unlock(session, "ali"))
    assert login(client, "ali").status_code == 200


def test_successful_login_resets_the_failure_counter(client: TestClient, db: Database) -> None:
    db.make_user("ali")
    for _ in range(4):
        login(client, "ali", "Wrong-pass1")
    assert login(client, "ali").status_code == 200
    for _ in range(4):
        assert login(client, "ali", "Wrong-pass1").status_code == 401


def test_lookalike_usernames_are_one_account(client: TestClient, db: Database) -> None:
    db.make_user("علي۱")

    assert login(client, "علی1").status_code == 200
    assert login(client, " علي ۱ ").status_code == 200
    with pytest.raises(manage.CommandError, match="already exists"):
        db.make_user("علی1")


def test_fourth_device_signs_out_the_oldest(client: TestClient, db: Database) -> None:
    db.make_user("ali")
    devices: list[httpx.Cookies] = []
    for _ in range(4):
        assert login(client, "ali").status_code == 200
        devices.append(device(client))

    client.cookies = devices[0]
    assert client.get(ME).status_code == 401
    assert client.post("/api/auth/refresh").status_code == 401
    for cookies in devices[1:]:
        client.cookies = cookies
        assert client.get(ME).status_code == 200


def test_change_password_keeps_this_device_and_signs_out_the_others(
    client: TestClient, db: Database
) -> None:
    db.make_user("ali", must_change=True)
    login(client, "ali")
    other = device(client)
    login(client, "ali")

    def change(current: str, new: str) -> httpx.Response:
        body = {"current_password": current, "new_password": new}
        response: httpx.Response = client.post("/api/auth/change-password", json=body)
        return response

    assert change("Wrong-pass1", NEW_PASSWORD).json() == {
        "detail": {"code": "invalid_current_password"}
    }
    weak = change(PASSWORD, "short")
    assert weak.status_code == 422
    assert weak.json()["detail"] == {
        "code": "weak_password",
        "problems": ["too_short", "needs_uppercase", "needs_digit"],
    }
    assert change(PASSWORD, PASSWORD).json()["detail"]["problems"] == ["same_as_current"]

    assert change(PASSWORD, NEW_PASSWORD).status_code == 204

    assert client.get(ME).json()["must_change_password"] is False
    client.cookies = other
    assert client.get(ME).status_code == 401
    assert login(client, "ali").status_code == 401
    assert login(client, "ali", NEW_PASSWORD).status_code == 200


def test_refresh_renews_access_and_logout_ends_the_session(
    client: TestClient, db: Database
) -> None:
    db.make_user("ali")
    login(client, "ali")

    client.cookies.delete(ACCESS_COOKIE)
    assert client.get(ME).status_code == 401
    refreshed = client.post("/api/auth/refresh")
    assert refreshed.status_code == 200
    assert refreshed.json()["username"] == "ali"
    assert client.get(ME).status_code == 200

    session_cookies = device(client)
    assert client.post("/api/auth/logout").status_code == 204
    assert ACCESS_COOKIE not in client.cookies
    assert REFRESH_COOKIE not in client.cookies
    client.cookies = session_cookies  # a copied cookie must not outlive the logout
    assert client.get(ME).status_code == 401
    assert client.post("/api/auth/refresh").status_code == 401


def test_forged_or_foreign_tokens_are_refused(client: TestClient, db: Database) -> None:
    db.make_user("ali")
    login(client, "ali")
    genuine = client.cookies[ACCESS_COOKIE]
    claims = jwt.decode(genuine, options={"verify_signature": False})

    forged = jwt.encode(claims, "another-secret-0123456789abcdef0123456789", algorithm="HS256")
    for token in (forged, genuine[:-2], "not-a-token"):
        # Replace the genuine cookie; a second cookie of the same name would hide the forgery.
        client.cookies.delete(ACCESS_COOKIE)
        client.cookies.set(ACCESS_COOKIE, token, domain="testserver.local", path="/api")
        sent = client.get(ME)
        assert sent.request.headers["cookie"].count(ACCESS_COOKIE) == 1
        assert token in sent.request.headers["cookie"]
        assert sent.status_code == 401


@pytest.mark.parametrize(
    "command",
    [
        lambda session: manage.set_active(session, "ali", False),
        lambda session: manage.reset_password(session, "ali", NEW_PASSWORD),
        lambda session: manage.set_role(session, "ali", "admin"),
    ],
    ids=["deactivate", "reset-password", "set-role"],
)
def test_developer_actions_cut_devices_off_immediately(
    client: TestClient, db: Database, command: Callable[[AsyncSession], Awaitable[str]]
) -> None:
    db.make_user("ali")
    login(client, "ali")
    assert client.get(ME).status_code == 200

    db.run(command)

    assert client.get(ME).status_code == 401
    assert client.post("/api/auth/refresh").status_code == 401


def test_reset_password_forces_a_change_and_clears_the_lock(
    client: TestClient, db: Database
) -> None:
    db.make_user("ali")
    for _ in range(5):
        login(client, "ali", "Wrong-pass1")

    db.run(lambda session: manage.reset_password(session, "ali", NEW_PASSWORD))

    response = login(client, "ali", NEW_PASSWORD)
    assert response.status_code == 200
    assert response.json()["must_change_password"] is True


def test_state_changing_requests_need_our_origin_and_header(
    client: TestClient, db: Database
) -> None:
    db.make_user("ali")
    body = {"username": "ali", "password": PASSWORD}
    refused = {"detail": {"code": "csrf_failed"}}

    for headers in (
        {CSRF_HEADER: ""},
        {"Origin": "https://evil.example"},
        {"Origin": ""},
    ):
        response = client.post("/api/auth/login", json=body, headers=headers)
        assert response.status_code == 403
        assert response.json() == refused

    assert client.post("/api/auth/login", json=body, headers={"Origin": ORIGIN}).status_code == 200


def test_role_and_forced_password_change_gate_business_endpoints(
    client: TestClient, db: Database
) -> None:
    db.make_user("staff1", "staff")
    db.make_user("boss", "admin")
    db.make_user("newbie", "admin", must_change=True)

    assert client.get("/api/_probe/products").status_code == 401

    login(client, "staff1")
    assert client.get("/api/_probe/products").json() == "staff"
    forbidden = client.get("/api/_probe/settings")
    assert forbidden.status_code == 403
    assert forbidden.json() == {"detail": {"code": "forbidden"}}

    login(client, "boss")
    assert client.get("/api/_probe/settings").json() == "admin"

    login(client, "newbie")
    blocked = client.get("/api/_probe/settings")
    assert blocked.status_code == 403
    assert blocked.json() == {"detail": {"code": "password_change_required"}}
    assert client.get(ME).status_code == 200


def test_cli_account_lifecycle_and_security_log(client: TestClient, db: Database) -> None:
    db.make_user("typo", "staff")
    login(client, "typo")
    login(client, "typo", "Wrong-pass1")

    with pytest.raises(manage.CommandError, match="No account"):
        db.run(lambda session: manage.unlock(session, "missing"))
    with pytest.raises(manage.CommandError, match="policy"):
        db.run(lambda session: manage.create_user(session, "weak", "ضعیف", "password", "staff"))
    with pytest.raises(manage.CommandError, match="Role"):
        db.run(lambda session: manage.create_user(session, "root", "ریشه", PASSWORD, "guest"))

    db.run(lambda session: manage.set_display_name(session, "typo", "علی رضایی"))
    assert db.user("typo").display_name == "علی رضایی"
    listing = db.run(manage.list_users)
    assert "typo\tعلی رضایی\tstaff\tactive devices=1" in listing

    with pytest.raises(manage.CommandError, match="audit records"):
        db.run(lambda session: manage.delete_user(session, "typo"))
    db.run(lambda session: manage.set_active(session, "typo", False))
    assert login(client, "typo").status_code == 401

    async def event_types(session: AsyncSession) -> list[str]:
        return list(
            (
                await session.scalars(select(SecurityEvent.event_type).order_by(SecurityEvent.id))
            ).all()
        )

    assert db.run(event_types) == [
        "user_created",
        "login_success",
        "login_failed",
        "display_name_changed",
        "user_deactivated",
        "login_failed",
    ]
    log = db.run(lambda session: manage.security_events(session, 3))
    assert [line.split("\t")[1:] for line in log.splitlines()] == [
        ["display_name_changed", "typo", "cli"],
        ["user_deactivated", "typo", "cli"],
        ["login_failed", "typo", "testclient"],
    ]
