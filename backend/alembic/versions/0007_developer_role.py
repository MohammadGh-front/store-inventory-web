"""Add the distinct developer account role."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0007_developer_role"
down_revision = "0006_backups"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "security_events",
        sa.Column("details", postgresql.JSONB(), nullable=False, server_default="{}"),
    )
    op.drop_constraint(op.f("ck_users_role_valid"), "users", type_="check")
    op.create_check_constraint("role_valid", "users", "role IN ('developer', 'admin', 'staff')")


def downgrade() -> None:
    op.drop_column("security_events", "details")
    # Refuse downgrade while developer accounts exist; never silently change their roles.
    op.drop_constraint(op.f("ck_users_role_valid"), "users", type_="check")
    op.create_check_constraint("role_valid", "users", "role IN ('admin', 'staff')")
