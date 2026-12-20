"""Add Super Admin and promote only the existing normalized admin account safely."""

from alembic import op

revision = "0010_super_admin"
down_revision = "0009_text_prices_staff_events"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint(op.f("ck_users_role_valid"), "users", type_="check")
    op.create_check_constraint(
        "role_valid", "users", "role IN ('developer', 'super_admin', 'admin', 'staff')"
    )
    # Passwords, display names, audit/inventory data and Developer roles are untouched.
    op.execute("""WITH promoted AS (
        UPDATE users SET role='super_admin' WHERE username_normalized='admin' AND role='admin'
        RETURNING id, username
    ), audited AS (
        INSERT INTO security_events (event_type, user_id, username, source, details)
        SELECT 'role_changed', id, username, 'migration',
               '{"from":"admin","to":"super_admin"}'::jsonb FROM promoted
        RETURNING user_id
    ) DELETE FROM refresh_sessions WHERE user_id IN (SELECT user_id FROM audited);""")


def downgrade() -> None:
    op.execute("""DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM users WHERE role='super_admin') THEN
            RAISE EXCEPTION 'Cannot downgrade: Super Admin roles must be preserved';
        END IF;
    END $$;""")
    op.drop_constraint(op.f("ck_users_role_valid"), "users", type_="check")
    op.create_check_constraint("role_valid", "users", "role IN ('developer', 'admin', 'staff')")
