"""Admin settings stored in the database

Revision ID: 0004_app_settings
Revises: 0003_products
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0004_app_settings"
down_revision: str | Sequence[str] | None = "0003_products"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(length=64), nullable=False),
        sa.Column("value", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("key", name=op.f("pk_app_settings")),
    )


def downgrade() -> None:
    op.drop_table("app_settings")
