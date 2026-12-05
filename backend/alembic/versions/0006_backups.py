"""Backup jobs and S3 delivery outbox.

Revision ID: 0006_backups
Revises: 0005_bale_outbox
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0006_backups"
down_revision: str | Sequence[str] | None = "0005_bale_outbox"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "backups",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("trigger", sa.String(16), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("stage", sa.String(24), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("filename", sa.String(200)),
        sa.Column("size", sa.BigInteger()),
        sa.Column("sha256", sa.String(64)),
        sa.Column("error_code", sa.String(64)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_backups_status", "backups", ["status"])
    op.create_table(
        "backup_upload_outbox",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("backup_id", sa.Uuid(), sa.ForeignKey("backups.id"), nullable=False, unique=True),
        sa.Column("destination", sa.Text(), nullable=False),
        sa.Column("object_key", sa.String(300), nullable=False),
        sa.Column("priority", sa.SmallInteger(), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("error_code", sa.String(64)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_backup_upload_outbox_status", "backup_upload_outbox", ["status"])


def downgrade() -> None:
    op.drop_table("backup_upload_outbox")
    op.drop_table("backups")
