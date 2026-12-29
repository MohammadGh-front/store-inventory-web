"""Nullable retail prices and independently resettable daily Staff counters."""

import sqlalchemy as sa

from alembic import op

revision = "0011_staff_controls"
down_revision = "0010_super_admin"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column("products", "retail_price", existing_type=sa.Text(), nullable=True)
    op.create_table(
        "staff_daily_usage",
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("usage_date", sa.Date(), nullable=False),
        sa.Column("change_count", sa.Integer(), nullable=False),
        sa.CheckConstraint("change_count >= 0", name="count_nonnegative"),
    )
    # Preserve today's already-spent allowance without modifying historical audit events.
    op.execute("""INSERT INTO staff_daily_usage (user_id, usage_date, change_count)
        SELECT e.user_id, (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Tehran')::date, count(*)
        FROM staff_product_change_events e JOIN users u ON u.id=e.user_id
        WHERE u.role='staff' AND (e.created_at AT TIME ZONE 'Asia/Tehran')::date =
            (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Tehran')::date GROUP BY e.user_id""")


def downgrade() -> None:
    op.execute("""DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM products WHERE retail_price IS NULL)
            OR EXISTS (SELECT 1 FROM staff_daily_usage WHERE change_count > 0) THEN
            RAISE EXCEPTION 'Cannot downgrade without losing optional prices or Staff usage';
        END IF;
    END $$""")
    op.drop_table("staff_daily_usage")
    op.alter_column("products", "retail_price", existing_type=sa.Text(), nullable=False)
