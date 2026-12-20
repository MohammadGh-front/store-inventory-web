from datetime import timedelta
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient
from pytest_httpx import HTTPXMock
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core import bale
from app.core.app_settings import get_text
from app.core.crypto import decrypt
from app.core.security import now_utc
from app.models import BaleOutbox, Product, User
from tests.conftest import Database, login
from tests.test_products import PRODUCTS, create, patch

SETTINGS = "/api/settings"
OUTBOX = "/api/bale-outbox"
BALE_SEND = "https://tapi.bale.ai/botfake-token/sendMessage"


def configure_bale(client: TestClient, *, enabled: bool = True) -> None:
    body = {"bale_enabled": enabled, "bale_bot_token": "fake-token", "bale_chat_id": "12345"}
    assert client.patch(SETTINGS, json=body).status_code == 200


def outbox_rows(db: Database) -> list[BaleOutbox]:
    async def work(session: AsyncSession) -> list[BaleOutbox]:
        return list(await session.scalars(select(BaleOutbox).order_by(BaleOutbox.created_at)))

    return db.run(work)


def make_actor(role: str = "staff") -> User:
    return User(
        id=1,
        username="ali",
        username_normalized="ali",
        display_name="علی رضایی",
        password_hash="",
        role=role,
    )


def make_product(name: str = "شیر کم چرب", retail_price: int = 52000) -> Product:
    return Product(name=name, retail_price=retail_price, version=1)


def run_tick(db: Database) -> None:
    """One worker pass, the way `scheduler.py` calls it: its own session, one pass."""
    db.run(lambda session: bale.run_outbox_tick(session, db.settings))


# --- Message templates (P7 Q&A batch, owner-provided exact Persian text) -----------


def test_add_message_matches_the_approved_template() -> None:
    message = bale._product_message("product_created", make_actor(), make_product(), [])
    assert message is not None
    lines = message.splitlines()
    assert lines[0] == "➕ محصول جدید ثبت شد"
    assert lines[1] == "👤 کاربر: علی رضایی (کارمند)"
    assert lines[2] == "📦 نام محصول: شیر کم چرب"
    assert lines[3] == "💰 قیمت تک: 52,000 تومان"
    assert lines[4].startswith("⏰ زمان: ")


def test_delete_message_matches_the_approved_template() -> None:
    message = bale._product_message("product_deleted", make_actor("admin"), make_product(), [])
    assert message is not None
    lines = message.splitlines()
    assert lines[0] == "🗑️ محصول حذف شد"
    assert lines[1] == "👤 کاربر: علی رضایی (مدیر)"
    assert lines[2] == "📦 نام محصول: شیر کم چرب"
    assert lines[3].startswith("⏰ زمان: ")


def test_edit_message_describes_the_price_change() -> None:
    changes: list[tuple[str, str | None, str | None]] = [("retail_price", "48000", "52000")]
    message = bale._product_message("product_updated", make_actor(), make_product(), changes)
    assert message is not None
    lines = message.splitlines()
    assert lines[0] == "✏️ محصول ویرایش شد"
    assert lines[3] == "📝 تغییرات: قیمت تک از 48000 به 52000 تغییر یافت"


def test_edit_message_ignores_sensitive_and_legacy_date_fields() -> None:
    """Even an Admin's own edit to Code/Supplier is left out of the Bale message (item 4)."""
    changes: list[tuple[str, str | None, str | None]] = [
        ("code", "001-Ab/آذین", "=SUM(1,2)"),
        ("supplier", "الف", "ب"),
        ("retail_price_date", "2020-01-01", "2026-01-01"),
        ("wholesale_price_date", None, "2026-01-01"),
    ]
    actor = make_actor("admin")
    message = bale._product_message("product_updated", actor, make_product(), changes)
    assert message is None  # nothing left to report once the hidden fields are dropped


def test_edit_message_with_one_hidden_and_one_visible_change_shows_only_the_visible_one() -> None:
    changes: list[tuple[str, str | None, str | None]] = [
        ("code", "1", "2"),
        ("name", "ماست", "شیر"),
    ]
    actor = make_actor("admin")
    message = bale._product_message("product_updated", actor, make_product(), changes)
    assert message is not None
    assert "تغییرات: نام از ماست به شیر تغییر یافت" in message
    assert "کد" not in message  # no mention of the Code field or its label


# --- Enqueueing on product mutations ------------------------------------------------


def test_create_update_delete_each_enqueue_a_bale_message(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    configure_bale(client)

    product = create(client)
    rows = outbox_rows(db)
    assert len(rows) == 1
    assert "➕ محصول جدید ثبت شد" in rows[0].payload["text"]
    assert rows[0].status == "pending"
    assert rows[0].priority == 2

    patch(client, product["id"], version=1, retail_price=60000)
    rows = outbox_rows(db)
    assert len(rows) == 2
    assert "قیمت تک از 52000 به 60000 تغییر یافت" in rows[1].payload["text"]

    assert client.delete(f"{PRODUCTS}/{product['id']}").status_code == 204
    rows = outbox_rows(db)
    assert len(rows) == 3
    assert "🗑️ محصول حذف شد" in rows[2].payload["text"]


def test_nothing_is_enqueued_while_bale_is_not_configured(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    create(client)  # Bale was never configured
    assert outbox_rows(db) == []


def test_admin_only_code_change_enqueues_nothing(client: TestClient, db: Database) -> None:
    """An Admin may change Code; the Bale audience must still never see it (item 4)."""
    db.make_user("boss", "admin")
    login(client, "boss")
    configure_bale(client)
    product = create(client)
    before = len(outbox_rows(db))  # the create message
    assert before == 1

    patch(client, product["id"], version=1, code=42)
    assert len(outbox_rows(db)) == before  # no new row for a Code-only edit


# --- Settings API --------------------------------------------------------------------


def test_bale_settings_save_independently_of_the_catalog_switch(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    assert client.patch(SETTINGS, json={"catalog_enabled": True}).status_code == 200

    configure_bale(client)
    saved = client.get(SETTINGS).json()
    assert saved["catalog_enabled"] is True  # untouched by the Bale-only PATCH
    assert saved["bale_enabled"] is True
    assert saved["bale_bot_token"] == "********"  # never the real token (D179 fix)
    assert saved["bale_chat_id"] == "12345"


def test_the_bot_token_is_encrypted_at_rest(client: TestClient, db: Database) -> None:
    """D179 owner-required fix: the database never holds the plaintext token."""
    db.make_user("boss", "admin")
    login(client, "boss")
    configure_bale(client)

    async def stored_token(session: AsyncSession) -> str:
        return await get_text(session, bale.BALE_BOT_TOKEN)

    raw = db.run(stored_token)
    assert raw != "fake-token"
    assert raw != ""
    assert decrypt(raw, db.settings) == "fake-token"  # but it decrypts back correctly


def test_saving_the_masked_placeholder_keeps_the_old_token(
    client: TestClient, db: Database, httpx_mock: HTTPXMock
) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    configure_bale(client)
    assert client.get(SETTINGS).json()["bale_bot_token"] == "********"

    # Changing only the chat ID re-sends the masked placeholder, as the real UI does.
    resaved = client.patch(SETTINGS, json={"bale_bot_token": "********", "bale_chat_id": "99999"})
    assert resaved.status_code == 200
    assert resaved.json()["bale_chat_id"] == "99999"

    enqueue(db, "پیام آزمایشی")
    httpx_mock.add_response(url=BALE_SEND, json={"ok": True})
    run_tick(db)
    assert outbox_rows(db)[0].status == "sent"  # the original token still works


def test_saving_an_empty_token_clears_it(client: TestClient, db: Database) -> None:
    """An empty string is a real value (clear it), unlike the masked placeholder."""
    db.make_user("boss", "admin")
    login(client, "boss")
    configure_bale(client)

    cleared = client.patch(SETTINGS, json={"bale_bot_token": ""})
    assert cleared.status_code == 200
    assert cleared.json()["bale_bot_token"] == ""
    assert client.get(SETTINGS).json()["bale_bot_token"] == ""


def test_disabling_bale_marks_queued_messages_ignored(client: TestClient, db: Database) -> None:
    """D75: existing queued rows stop retrying once Bale is turned off."""
    db.make_user("boss", "admin")
    login(client, "boss")
    configure_bale(client)
    create(client)
    assert outbox_rows(db)[0].status == "pending"

    configure_bale(client, enabled=False)
    assert outbox_rows(db)[0].status == "ignored"

    # Re-enabling does not resurrect an ignored row.
    configure_bale(client, enabled=True)
    assert outbox_rows(db)[0].status == "ignored"


# --- The outbox worker ---------------------------------------------------------------


def enqueue(db: Database, text: str, *, status: str = "pending", retry_count: int = 0) -> None:
    async def work(session: AsyncSession) -> None:
        session.add(
            BaleOutbox(
                event_type="product_created",
                payload={"text": text},
                priority=2,
                status=status,
                retry_count=retry_count,
            )
        )

    db.run(work)


def configure_db(db: Database) -> None:
    async def work(session: AsyncSession) -> None:
        await bale.save_config(
            session, db.settings, enabled=True, token="fake-token", chat_id="12345"
        )

    db.run(work)


def age_rows(db: Database, by: timedelta) -> None:
    async def work(session: AsyncSession) -> None:
        for row in await session.scalars(select(BaleOutbox)):
            row.updated_at = now_utc() - by

    db.run(work)


def test_worker_sends_a_pending_row_and_marks_it_sent(db: Database, httpx_mock: HTTPXMock) -> None:
    configure_db(db)
    enqueue(db, "پیام آزمایشی")
    httpx_mock.add_response(url=BALE_SEND, json={"ok": True})

    run_tick(db)

    assert outbox_rows(db)[0].status == "sent"
    sent_request = httpx_mock.get_requests()[0]
    assert sent_request.headers["content-type"] == "application/json"


def test_worker_retries_then_fails_after_five_attempts(db: Database, httpx_mock: HTTPXMock) -> None:
    configure_db(db)
    enqueue(db, "پیام آزمایشی", retry_count=4)  # one failure away from the limit
    httpx_mock.add_exception(httpx.ConnectError("boom"))

    run_tick(db)

    row = outbox_rows(db)[0]
    assert row.status == "failed"
    assert row.retry_count == 5


def test_worker_resets_a_stale_processing_row(db: Database, httpx_mock: HTTPXMock) -> None:
    configure_db(db)
    enqueue(db, "پیام آزمایشی", status="processing")
    age_rows(db, timedelta(minutes=10))
    httpx_mock.add_response(url=BALE_SEND, json={"ok": True})

    run_tick(db)

    assert outbox_rows(db)[0].status == "sent"  # reset to pending, then sent this same tick


def test_worker_prunes_old_sent_and_failed_rows(db: Database, httpx_mock: HTTPXMock) -> None:
    enqueue(db, "قدیمی - ارسال‌شده", status="sent")
    enqueue(db, "قدیمی - ناموفق", status="failed", retry_count=5)
    age_rows(db, timedelta(days=31))
    configure_db(db)

    run_tick(db)

    assert outbox_rows(db) == []


def test_worker_does_nothing_when_bale_is_not_configured(
    db: Database, httpx_mock: HTTPXMock
) -> None:
    enqueue(db, "پیام آزمایشی")  # Bale never configured in this test

    run_tick(db)

    assert outbox_rows(db)[0].status == "pending"  # untouched
    assert httpx_mock.get_requests() == []  # no network call was attempted


def test_a_second_worker_skips_its_tick_while_the_first_holds_the_lock(
    db: Database, httpx_mock: HTTPXMock
) -> None:
    configure_db(db)
    enqueue(db, "پیام آزمایشی")
    # No response is registered: the locked tick must make no HTTP call at all.

    async def hold_lock_and_tick() -> None:
        # A separate connection simulates a second worker instance already mid-tick:
        # Postgres ties a session-level advisory lock to the connection that took it,
        # so only a different connection attempting the same key can observe it busy.
        engine = create_async_engine(db.settings.database_url, poolclass=NullPool)
        holder = async_sessionmaker(engine, expire_on_commit=False)()
        try:
            await holder.execute(select(func.pg_try_advisory_lock(bale._ADVISORY_LOCK_KEY)))
            async with async_sessionmaker(engine, expire_on_commit=False)() as session:
                await bale.run_outbox_tick(session, db.settings)
        finally:
            await holder.close()
            await engine.dispose()

    db.run(lambda _session: hold_lock_and_tick())

    assert outbox_rows(db)[0].status == "pending"  # the locked tick did nothing
    assert httpx_mock.get_requests() == []


# --- The outbox admin API -------------------------------------------------------------


def test_outbox_list_is_admin_only(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    db.make_user("ali", "staff")
    assert client.get(OUTBOX).status_code == 401
    login(client, "ali")
    assert client.get(OUTBOX).status_code == 403
    login(client, "boss")
    assert client.get(OUTBOX).status_code == 200


def test_outbox_retry_resets_a_failed_row_and_refuses_other_statuses(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    configure_bale(client)
    create(client)
    row_id = str(outbox_rows(db)[0].id)

    assert client.post(f"{OUTBOX}/{row_id}/retry").status_code == 409  # still pending

    async def fail_it(session: AsyncSession) -> None:
        row = (await session.scalars(select(BaleOutbox))).one()
        row.status = "failed"
        row.retry_count = 5

    db.run(fail_it)
    retried = client.post(f"{OUTBOX}/{row_id}/retry")
    assert retried.status_code == 200
    body = retried.json()
    assert body["status"] == "pending"
    assert body["retry_count"] == 0
    assert outbox_rows(db)[0].status == "pending"
    assert outbox_rows(db)[0].retry_count == 0


def test_outbox_delete_only_works_on_a_failed_row(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    configure_bale(client)
    create(client)
    row_id = str(outbox_rows(db)[0].id)

    assert client.delete(f"{OUTBOX}/{row_id}").status_code == 409  # still pending

    async def fail_it(session: AsyncSession) -> None:
        row = (await session.scalars(select(BaleOutbox))).one()
        row.status = "failed"

    db.run(fail_it)
    assert client.delete(f"{OUTBOX}/{row_id}").status_code == 204
    assert outbox_rows(db) == []


def test_outbox_actions_on_an_unknown_id_are_404(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    missing = str(uuid4())
    assert client.post(f"{OUTBOX}/{missing}/retry").status_code == 404
    assert client.delete(f"{OUTBOX}/{missing}").status_code == 404
    assert client.post(f"{OUTBOX}/not-a-uuid/retry").status_code == 404
