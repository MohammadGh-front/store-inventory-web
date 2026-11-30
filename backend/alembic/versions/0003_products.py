"""Products and product history

Revision ID: 0003_products
Revises: 0002_auth
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003_products"
down_revision: str | Sequence[str] | None = "0002_auth"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "products",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("name_normalized", sa.String(length=200), nullable=False),
        sa.Column("code", sa.BigInteger(), nullable=True),
        sa.Column("supplier", sa.String(length=200), nullable=True),
        sa.Column("purchase_price", sa.BigInteger(), nullable=True),
        sa.Column("purchase_price_date", sa.Date(), nullable=True),
        sa.Column("retail_price", sa.BigInteger(), nullable=False),
        sa.Column("retail_price_date", sa.Date(), nullable=False),
        sa.Column("wholesale_price", sa.BigInteger(), nullable=True),
        sa.Column("wholesale_price_date", sa.Date(), nullable=True),
        sa.Column("image", sa.String(length=64), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("code >= 0", name=op.f("ck_products_code_non_negative")),
        sa.CheckConstraint(
            "purchase_price >= 0", name=op.f("ck_products_purchase_price_non_negative")
        ),
        sa.CheckConstraint("retail_price >= 0", name=op.f("ck_products_retail_price_non_negative")),
        sa.CheckConstraint(
            "wholesale_price >= 0", name=op.f("ck_products_wholesale_price_non_negative")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_products")),
    )
    op.create_index(
        op.f("ix_products_name_normalized"), "products", ["name_normalized"], unique=False
    )
    op.create_index(op.f("ix_products_updated_at"), "products", ["updated_at"], unique=False)
    op.create_table(
        "product_history",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("actor_id", sa.Integer(), nullable=True),
        sa.Column("action", sa.String(length=16), nullable=False),
        sa.Column("field", sa.String(length=32), nullable=True),
        sa.Column("old_value", sa.Text(), nullable=True),
        sa.Column("new_value", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["actor_id"],
            ["users.id"],
            name=op.f("fk_product_history_actor_id_users"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name=op.f("fk_product_history_product_id_products")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_product_history")),
    )
    op.create_index(
        op.f("ix_product_history_product_id"), "product_history", ["product_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_product_history_product_id"), table_name="product_history")
    op.drop_table("product_history")
    op.drop_index(op.f("ix_products_updated_at"), table_name="products")
    op.drop_index(op.f("ix_products_name_normalized"), table_name="products")
    op.drop_table("products")
