import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    Uuid,
    event,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import (
    Mapped,
    ORMExecuteState,
    Session,
    mapped_column,
    with_loader_criteria,
)

from app.core.security import now_utc
from app.db.base import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('developer', 'super_admin', 'admin', 'staff')", name="role_valid"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    # As typed at creation, for display. Matching always uses username_normalized (D120).
    username: Mapped[str] = mapped_column(String(64))
    username_normalized: Mapped[str] = mapped_column(String(64), unique=True)
    display_name: Mapped[str] = mapped_column(String(100))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(16))
    is_active: Mapped[bool] = mapped_column(default=True)
    must_change_password: Mapped[bool] = mapped_column(default=True)
    failed_login_count: Mapped[int] = mapped_column(default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class RefreshSession(Base):
    """One logged-in device. Revoking a session deletes its row (D116, D117, D121)."""

    __tablename__ = "refresh_sessions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_used_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class SecurityEvent(Base):
    """Developer-only security log, read through `manage.py security-events` (D129)."""

    __tablename__ = "security_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_type: Mapped[str] = mapped_column(String(32), index=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict, server_default="{}")
    # SET NULL keeps the event when a mistaken account is deleted; username stays as text.
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    username: Mapped[str] = mapped_column(String(64))
    source: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )


class AppSetting(Base):
    """Admin operational settings (D54). Read and written through `app.core.app_settings`."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text)


class Product(Base):
    """A product. Deleting sets `deleted_at`; the row, image, and history are kept (D139)."""

    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    # Comparison form for the duplicate-name warning (D141) and, later, search.
    name_normalized: Mapped[str] = mapped_column(String(200), index=True)
    # Admin-only fields (README §3.1 item 4). NULL until an Admin fills them in.
    code: Mapped[str | None] = mapped_column(Text)
    supplier: Mapped[str | None] = mapped_column(String(200))
    # Prices preserve trimmed text (D237); only the product name is required.
    purchase_price: Mapped[str | None] = mapped_column(Text)
    purchase_price_date: Mapped[date | None] = mapped_column(Date)
    dollar_price: Mapped[str | None] = mapped_column(Text)
    retail_price: Mapped[str | None] = mapped_column(Text)
    # Legacy sale dates are retained for old data, but no longer read or updated by the API.
    retail_price_date: Mapped[date | None] = mapped_column(Date)
    wholesale_price: Mapped[str | None] = mapped_column(Text)
    wholesale_price_date: Mapped[date | None] = mapped_column(Date)
    image: Mapped[str | None] = mapped_column(String(64))
    # Incremented on every field edit; a save with a stale version is refused (D143).
    version: Mapped[int] = mapped_column(default=1)
    # Set in Python, not by the database, so the values are known without a re-read.
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now_utc, index=True
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class StaffDailyUsage(Base):
    __tablename__ = "staff_daily_usage"
    __table_args__ = (CheckConstraint("change_count >= 0", name="count_nonnegative"),)

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    usage_date: Mapped[date] = mapped_column(Date)
    change_count: Mapped[int] = mapped_column(default=0)


class StaffProductChangeEvent(Base):
    """One committed Staff save/delete, independent of per-field product history."""

    __tablename__ = "staff_product_change_events"
    __table_args__ = (Index("ix_staff_changes_user_created", "user_id", "created_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    action: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class BaleOutbox(Base):
    """Durable queue for Bale notifications (README §9, D38, D74-D81).

    A product mutation writes its row in the same transaction, so delivery never
    blocks the request and is retried if it fails. `payload` carries the exact
    Persian text to send.
    """

    __tablename__ = "bale_outbox"
    __table_args__ = (CheckConstraint("priority IN (1, 2)", name="priority_valid"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    event_type: Mapped[str] = mapped_column(String(32))
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB)
    priority: Mapped[int] = mapped_column(SmallInteger)  # 1 critical, 2 normal
    status: Mapped[str] = mapped_column(String(16), default="pending")
    retry_count: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class ProductHistory(Base):
    """Audit trail of product changes: one row per changed field (D70)."""

    __tablename__ = "product_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    # RESTRICT is the `delete-user` guard: an account with history cannot be deleted (D128).
    # NULL means the Developer CLI.
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    action: Mapped[str] = mapped_column(String(16))  # created, updated, deleted, restored
    field: Mapped[str | None] = mapped_column(String(32))
    old_value: Mapped[str | None] = mapped_column(Text)
    new_value: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class BackupRecord(Base):
    __tablename__ = "backups"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    trigger: Mapped[str] = mapped_column(String(16))
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True)
    stage: Mapped[str] = mapped_column(String(24), default="queued")
    attempts: Mapped[int] = mapped_column(default=0)
    filename: Mapped[str | None] = mapped_column(String(200))
    size: Mapped[int | None] = mapped_column(BigInteger)
    sha256: Mapped[str | None] = mapped_column(String(64))
    error_code: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class BackupUpload(Base):
    """Destination snapshots keep retention correct after S3 settings change."""

    __tablename__ = "backup_upload_outbox"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    backup_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("backups.id"), unique=True)
    destination: Mapped[str] = mapped_column(Text)  # Fernet-encrypted config including credentials
    object_key: Mapped[str] = mapped_column(String(300))
    priority: Mapped[int] = mapped_column(SmallInteger, default=2)
    status: Mapped[str] = mapped_column(String(24), default="pending", index=True)
    attempts: Mapped[int] = mapped_column(default=0)
    error_code: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


@event.listens_for(Session, "do_orm_execute")
def _hide_deleted_products(state: ORMExecuteState) -> None:
    """Global soft-delete filter (D139): no SELECT returns a deleted product by accident.

    It applies to every ORM query in every session, including joins and aliases. The
    only way around it is to ask: `statement.execution_options(include_deleted=True)`.
    """
    if (
        state.is_select
        and not state.is_column_load
        and not state.is_relationship_load
        and not state.execution_options.get("include_deleted", False)
    ):
        state.statement = state.statement.options(
            with_loader_criteria(Product, Product.deleted_at.is_(None), include_aliases=True)
        )
