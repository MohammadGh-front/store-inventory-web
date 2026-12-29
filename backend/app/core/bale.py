"""Bale messenger notifications (README §9, D9, D19, D38, D74-D81, P7 Q&A batch).

Product add/edit/delete writes a row to the `bale_outbox` table in the same
transaction as the change, so saving a product never waits on Bale and nothing is
lost if delivery fails. A single APScheduler worker (`run_outbox_tick`) sends due
rows every 60 seconds; see `app/core/scheduler.py` for where it is started.

Configuration (bot token, chat ID, enabled flag) is Admin-only. The bot token is a
secret exactly like the S3 credentials of P8 (README §8, D61): it is encrypted with
Fernet before it reaches `app_settings`, using the same `SETTINGS_ENCRYPTION_KEY`
that key will use, and decrypted only in memory, right before the worker calls the
Bale API. `read_config` always returns the real decrypted token; the Settings API
masks it for display (`app/api/settings.py`), the same split P8 will need for S3.
"""

import logging
from datetime import datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import jalali
from app.core.app_settings import get_flag, get_text, set_flag, set_text
from app.core.backup_policy import S3_ALERT_ACTIVE, S3_ALERT_DELIVERED, S3_ALERT_START
from app.core.config import Settings
from app.core.crypto import decrypt, encrypt
from app.core.prices import display_price
from app.core.product_access import HIDE_PURCHASE
from app.core.security import now_utc
from app.core.staff_limits import policy_lock
from app.models import BaleOutbox, Product, User

logger = logging.getLogger(__name__)

BALE_ENABLED = "bale_enabled"
BALE_BOT_TOKEN = "bale_bot_token"
BALE_CHAT_ID = "bale_chat_id"

_API_URL = "https://tapi.bale.ai/bot{token}/sendMessage"
_HTTP_TIMEOUT = 10.0  # seconds (D79)
_MAX_RETRIES = 5  # D76
_STALE_AFTER = timedelta(minutes=5)  # D79
_SENT_RETENTION = timedelta(days=7)  # D76
_FAILED_RETENTION = timedelta(days=30)  # D76, D81
_PRIORITY_NORMAL = 2  # product events; priority 1 (critical alerts) is P8's backup worker
_ADVISORY_LOCK_KEY = 0x42414C45  # "BALE" in hex, arbitrary but stable across workers (D79)

_ROLE_LABELS = {
    "developer": "توسعه‌دهنده",
    "super_admin": "مدیر ارشد",
    "admin": "مدیر",
    "staff": "کارمند",
}

# Field -> Persian label, for the edit message's «تغییرات» line. Code and Supplier are
# deliberately absent: Bale messages never include them, even for an Admin's own edit
# (README §3.1 item 4), so a change to either is silently left out of the list below.
_FIELD_LABELS = {
    "name": "نام",
    "purchase_price": "قیمت خرید",
    "purchase_price_date": "تاریخ قیمت خرید",
    "retail_price": "قیمت تک",
    "wholesale_price": "قیمت عمده",
    "image": "تصویر",
}


async def read_config(session: AsyncSession, settings: Settings) -> dict[str, Any]:
    """The real, decrypted bot token - never send this to the frontend as is."""
    return {
        "bale_enabled": await get_flag(session, BALE_ENABLED),
        "bale_bot_token": decrypt(await get_text(session, BALE_BOT_TOKEN), settings),
        "bale_chat_id": await get_text(session, BALE_CHAT_ID),
    }


async def save_config(
    session: AsyncSession, settings: Settings, *, enabled: bool, token: str, chat_id: str
) -> None:
    """`token` is the plaintext bot token; it is encrypted before it is stored."""
    await set_flag(session, BALE_ENABLED, enabled)
    await set_text(session, BALE_BOT_TOKEN, encrypt(token, settings))
    await set_text(session, BALE_CHAT_ID, chat_id)


async def _is_configured(session: AsyncSession, settings: Settings) -> tuple[bool, str, str]:
    """Bale is usable once enabled and both the token and chat ID are set."""
    config = await read_config(session, settings)
    token, chat_id = config["bale_bot_token"], config["bale_chat_id"]
    return bool(config["bale_enabled"] and token and chat_id), token, chat_id


def _short_id(outbox_id: Any) -> str:
    """A stable, short id for the message footer; the primary key itself is a UUID."""
    return str(outbox_id).replace("-", "")[:8]


def _actor_label(actor: User) -> str:
    return f"{actor.display_name} ({_ROLE_LABELS.get(actor.role, actor.role)})"


def _price_change_text(field: str, old: str | None, new: str | None) -> str:
    label = _FIELD_LABELS[field]
    if field == "image":
        return f"{label} تغییر یافت"
    if old is None:
        return f"{label} روی {new} تنظیم شد"
    if new is None:
        return f"{label} حذف شد"
    return f"{label} از {old} به {new} تغییر یافت"


def _product_message(
    event_type: str,
    actor: User,
    product: Product,
    changes: list[tuple[str, str | None, str | None]],
) -> str | None:
    """`None` when an edit has nothing to report (only Code/Supplier changed)."""
    lines: list[str]
    if event_type == "product_created":
        lines = [
            "➕ محصول جدید ثبت شد",
            f"👤 کاربر: {_actor_label(actor)}",
            f"📦 نام محصول: {product.name}",
            f"💰 قیمت تک: {display_price(product.retail_price)} تومان",
        ]
    elif event_type == "product_deleted":
        lines = [
            "🗑️ محصول حذف شد",
            f"👤 کاربر: {_actor_label(actor)}",
            f"📦 نام محصول: {product.name}",
        ]
    else:
        visible = [(field, old, new) for field, old, new in changes if field in _FIELD_LABELS]
        if not visible:
            return None
        described = "؛ ".join(_price_change_text(field, old, new) for field, old, new in visible)
        lines = [
            "✏️ محصول ویرایش شد",
            f"👤 کاربر: {_actor_label(actor)}",
            f"📦 نام محصول: {product.name}",
            f"📝 تغییرات: {described}",
        ]
    lines.append(f"⏰ زمان: {jalali.now_text()}")
    return "\n".join(lines)


async def enqueue_product_event(
    session: AsyncSession,
    settings: Settings,
    event_type: str,
    actor: User,
    product: Product,
    changes: list[tuple[str, str | None, str | None]] | None = None,
) -> None:
    """Insert the outbox row in the same transaction as the product change (D452).

    Does nothing if Bale is not configured (D75): no row is queued, so toggling
    configuration later has nothing stale to replay.
    """
    configured, _, _ = await _is_configured(session, settings)
    if not configured:
        return
    public_changes = [
        change
        for change in (changes or [])
        if change[0] not in {"purchase_price", "purchase_price_date"}
    ]
    public_message = _product_message(event_type, actor, product, public_changes)
    message = (
        public_message
        if await get_flag(session, HIDE_PURCHASE)
        else _product_message(event_type, actor, product, changes or [])
    )
    if message is None:
        return
    session.add(
        BaleOutbox(
            event_type=event_type,
            payload={"text": message, "public_text": public_message},
            priority=_PRIORITY_NORMAL,
            status="pending",
        )
    )


async def _send(token: str, chat_id: str, message: str) -> None:
    async with httpx.AsyncClient(timeout=_HTTP_TIMEOUT) as client:
        response = await client.post(
            _API_URL.format(token=token), json={"chat_id": chat_id, "text": message}
        )
        response.raise_for_status()


async def run_outbox_tick(session: AsyncSession, settings: Settings) -> None:
    """One worker pass: reset stale rows, send due ones, prune old ones.

    Called every 60 seconds (D38). Returns immediately if Bale is not configured
    (P7 Q&A batch): existing queued rows are left `pending`, never marked `ignored`
    automatically here - that only happens when the Admin explicitly disables Bale
    while rows are queued (`mark_unconfigured_as_ignored`).

    `pg_try_advisory_lock` is session-scoped, not transaction-scoped, so it stays
    held across every commit below even though the lock call itself commits nothing;
    it is always paired with `pg_advisory_unlock` in `finally` so the connection
    (reused from a pool) never leaks a held lock into a later, unrelated tick (D79).
    """
    locked = bool(await session.scalar(select(func.pg_try_advisory_lock(_ADVISORY_LOCK_KEY))))
    if not locked:
        return  # another worker instance already holds the lock this tick
    try:
        await _run_outbox_tick_locked(session, settings)
    finally:
        await session.scalar(select(func.pg_advisory_unlock(_ADVISORY_LOCK_KEY)))


async def _run_outbox_tick_locked(session: AsyncSession, settings: Settings) -> None:
    configured, token, chat_id = await _is_configured(session, settings)
    if not configured:
        return

    now = now_utc()
    await session.execute(
        update(BaleOutbox)
        .where(BaleOutbox.status == "processing", BaleOutbox.updated_at < now - _STALE_AFTER)
        .values(status="pending", updated_at=now)
    )
    await session.execute(
        delete(BaleOutbox).where(
            BaleOutbox.status == "sent", BaleOutbox.updated_at < now - _SENT_RETENTION
        )
    )
    await session.execute(
        delete(BaleOutbox).where(
            BaleOutbox.status == "failed", BaleOutbox.updated_at < now - _FAILED_RETENTION
        )
    )
    await session.commit()

    due = (
        await session.scalars(
            select(BaleOutbox)
            .where(BaleOutbox.status == "pending")
            .order_by(BaleOutbox.priority, BaleOutbox.created_at)
        )
    ).all()
    for row in due:
        claimed = await session.scalar(
            update(BaleOutbox)
            .where(BaleOutbox.id == row.id, BaleOutbox.status == "pending")
            .values(status="processing", updated_at=now_utc())
            .returning(BaleOutbox.id)
        )
        if claimed is None:
            continue
        await session.commit()
        message = row.payload["text"]
        if row.event_type.startswith("product_"):
            await policy_lock(session)
        if row.event_type.startswith("product_") and await get_flag(session, HIDE_PURCHASE):
            # Legacy queued edits have no trustworthy structured redaction; never replay them.
            message = (
                row.payload.get("public_text") if row.event_type == "product_updated" else message
            )
            if not message:
                row.status = "ignored"
                await session.commit()
                continue
        try:
            await _send(token, chat_id, f"{message}\n[شناسه: {_short_id(row.id)}]")
        except httpx.HTTPError:
            logger.warning("Bale delivery failed for outbox row %s", row.id)
            row.retry_count += 1
            row.status = "failed" if row.retry_count >= _MAX_RETRIES else "pending"
        else:
            row.status = "sent"
            if (
                row.event_type == "s3_failure"
                and await get_text(session, S3_ALERT_ACTIVE) == "true"
            ):
                start = await get_text(session, S3_ALERT_START)
                if start and row.created_at >= datetime.fromisoformat(start):
                    # Durable acknowledgement survives the outbox's seven-day pruning.
                    await set_text(session, S3_ALERT_DELIVERED, "true")
        row.updated_at = now_utc()
        await session.commit()


async def mark_unconfigured_as_ignored(session: AsyncSession) -> None:
    """Called when the Admin disables Bale (D75): stop retrying what is already queued."""
    await session.execute(
        update(BaleOutbox)
        .where(BaleOutbox.status.in_(("pending", "failed")))
        .values(status="ignored")
    )
