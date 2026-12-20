"""Free-text product Code and preserved, inactive sale dates.

Revision ID: 0008_product_code_text
Revises: 0007_developer_role
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0008_product_code_text"
down_revision: str | Sequence[str] | None = "0007_developer_role"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint(op.f("ck_products_code_non_negative"), "products", type_="check")
    op.alter_column(
        "products",
        "code",
        existing_type=sa.BigInteger(),
        type_=sa.Text(),
        postgresql_using="code::text",
        existing_nullable=True,
    )
    op.alter_column("products", "retail_price_date", existing_type=sa.Date(), nullable=True)


def downgrade() -> None:
    # Refuse lossy conversion: letters, leading zeros and NULL legacy dates cannot
    # be represented by the old schema. PostgreSQL rolls back this entire migration.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM products WHERE code IS NOT NULL AND
                (code !~ '^(0|[1-9][0-9]*)$' OR length(code) > 19)) THEN
                RAISE EXCEPTION 'Cannot downgrade: free-text Code values must be preserved';
            END IF;
            IF EXISTS (SELECT 1 FROM products WHERE code::numeric > 9223372036854775807) THEN
                RAISE EXCEPTION 'Cannot downgrade: Code exceeds BIGINT';
            END IF;
            IF EXISTS (SELECT 1 FROM products WHERE retail_price_date IS NULL) THEN
                RAISE EXCEPTION 'Cannot downgrade: legacy retail dates are NULL';
            END IF;
        END $$;
    """)
    op.alter_column(
        "products",
        "code",
        existing_type=sa.Text(),
        type_=sa.BigInteger(),
        postgresql_using="code::bigint",
        existing_nullable=True,
    )
    op.create_check_constraint(op.f("ck_products_code_non_negative"), "products", "code >= 0")
    op.alter_column("products", "retail_price_date", existing_type=sa.Date(), nullable=False)
