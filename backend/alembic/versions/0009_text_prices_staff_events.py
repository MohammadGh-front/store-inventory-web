"""Preserve every numeric price as text; add private dollar price and Staff events."""

import sqlalchemy as sa

from alembic import op

revision = "0009_text_prices_staff_events"
down_revision = "0008_product_code_text"
branch_labels = None
depends_on = None


def upgrade() -> None:
    for field in ("purchase_price", "retail_price", "wholesale_price"):
        op.drop_constraint(op.f(f"ck_products_{field}_non_negative"), "products", type_="check")
        op.alter_column(
            "products",
            field,
            existing_type=sa.BigInteger(),
            type_=sa.Text(),
            postgresql_using=f"{field}::text",
            existing_nullable=field != "retail_price",
        )
    op.add_column("products", sa.Column("dollar_price", sa.Text(), nullable=True))
    op.create_table(
        "staff_product_change_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("action", sa.String(16), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_staff_changes_user_created", "staff_product_change_events", ["user_id", "created_at"]
    )


def downgrade() -> None:
    # Do not destroy private prices, event history or textual prices on rollback.
    op.execute("""DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM staff_product_change_events) OR
           EXISTS (SELECT 1 FROM products WHERE dollar_price IS NOT NULL) THEN
            RAISE EXCEPTION 'Cannot downgrade: dollar prices or Staff events must be preserved';
        END IF;
    END $$;""")
    for field in ("purchase_price", "retail_price", "wholesale_price"):
        op.execute(f"""DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM products WHERE {field} IS NOT NULL AND
                ({field} !~ '^(0|[1-9][0-9]*)$' OR length({field}) > 19)) THEN
                RAISE EXCEPTION 'Cannot downgrade: free-text prices must be preserved';
            END IF;
            IF EXISTS (SELECT 1 FROM products WHERE {field}::numeric > 9223372036854775807) THEN
                RAISE EXCEPTION 'Cannot downgrade: price exceeds BIGINT';
            END IF;
        END $$;""")
        op.alter_column(
            "products",
            field,
            existing_type=sa.Text(),
            type_=sa.BigInteger(),
            postgresql_using=f"{field}::bigint",
            existing_nullable=field != "retail_price",
        )
        op.create_check_constraint(f"{field}_non_negative", "products", f"{field} >= 0")
    op.drop_column("products", "dollar_price")
    op.drop_table("staff_product_change_events")
