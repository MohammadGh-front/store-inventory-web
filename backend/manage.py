"""Developer CLI for account administration and product recovery (README §7, D128, D129, D139).

Run inside the backend container:

    docker compose exec backend python manage.py <command> [arguments]

These actions are Developer-only; nothing here is reachable from the Admin UI.
"""

import argparse
import asyncio
import getpass
import sys
from collections.abc import Awaitable, Callable

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.accounts import account_has_history, find_user, record_event, revoke_sessions
from app.core.config import get_settings
from app.core.policy import ACCOUNT_ROLES, Role
from app.core.security import hash_password, now_utc, password_problems, validate_username
from app.db.session import dispose_engine, get_session_factory
from app.models import Product, ProductHistory, RefreshSession, SecurityEvent, User

_SOURCE = "cli"


class CommandError(Exception):
    """A user-facing failure; printed without a traceback."""


async def _require_user(session: AsyncSession, username: str) -> User:
    user = await find_user(session, username, lock=True)
    if user is None:
        raise CommandError(f"No account named {username!r}.")
    return user


def _check_password(password: str) -> None:
    problems = password_problems(password, get_settings())
    if problems:
        raise CommandError(f"Password does not meet the policy: {', '.join(problems)}.")


def _check_role(role: str) -> None:
    if role not in ACCOUNT_ROLES:
        raise CommandError(f"Role must be one of: {', '.join(ACCOUNT_ROLES)}.")


async def create_user(
    session: AsyncSession, username: str, display_name: str, password: str, role: str
) -> str:
    _check_role(role)
    _check_password(password)
    display_name = display_name.strip()
    if not display_name:
        raise CommandError("Display name must not be empty.")
    try:
        normalized = validate_username(username)
    except ValueError as error:
        raise CommandError(str(error)) from error
    if await find_user(session, username) is not None:
        raise CommandError(f"An account matching {username!r} already exists.")
    user = User(
        username=username.strip(),
        username_normalized=normalized,
        display_name=display_name,
        password_hash=hash_password(password),
        role=role,
        must_change_password=True,  # D125
    )
    session.add(user)
    await session.flush()
    record_event(session, "user_created", user=user, source=_SOURCE)
    return f"Created {role} account {user.username!r}. It must change its password at first login."


async def set_role(session: AsyncSession, username: str, role: str) -> str:
    _check_role(role)
    user = await _require_user(session, username)
    user.role = role
    await revoke_sessions(session, user.id)  # takes effect immediately (D121)
    record_event(session, "role_changed", user=user, source=_SOURCE)
    return f"{user.username!r} is now {role}. Its devices were signed out."


async def set_display_name(session: AsyncSession, username: str, display_name: str) -> str:
    display_name = display_name.strip()
    if not display_name:
        raise CommandError("Display name must not be empty.")
    user = await _require_user(session, username)
    user.display_name = display_name
    record_event(session, "display_name_changed", user=user, source=_SOURCE)
    return f"Display name of {user.username!r} is now {display_name!r}."


async def set_active(session: AsyncSession, username: str, active: bool) -> str:
    user = await _require_user(session, username)
    user.is_active = active
    if not active:
        await revoke_sessions(session, user.id)
    record_event(
        session, "user_activated" if active else "user_deactivated", user=user, source=_SOURCE
    )
    return f"{user.username!r} is now {'active' if active else 'deactivated and signed out'}."


async def reset_password(session: AsyncSession, username: str, password: str) -> str:
    _check_password(password)
    user = await _require_user(session, username)
    user.password_hash = hash_password(password)
    user.must_change_password = True
    user.failed_login_count = 0
    user.locked_until = None
    await revoke_sessions(session, user.id)
    record_event(session, "password_reset", user=user, source=_SOURCE)
    return f"Password of {user.username!r} reset. It must be changed at next login."


async def unlock(session: AsyncSession, username: str) -> str:
    user = await _require_user(session, username)
    user.failed_login_count = 0
    user.locked_until = None
    record_event(session, "account_unlocked", user=user, source=_SOURCE)
    return f"{user.username!r} is unlocked."


async def delete_user(session: AsyncSession, username: str) -> str:
    user = await _require_user(session, username)
    name = user.username
    if await account_has_history(session, user):
        raise CommandError(
            f"{name!r} has change history/audit records and cannot be deleted. "
            "Use `deactivate` instead."
        )
    try:
        # ponytail: the "no change history" guard is the database itself. Tables that
        # reference an account as an actor (ProductHistory in P3) must use a restricting
        # foreign key, never CASCADE or SET NULL, so this delete fails for them.
        async with session.begin_nested():
            await session.delete(user)
    except IntegrityError as error:
        raise CommandError(
            f"{name!r} has change history and cannot be deleted. Use `deactivate` instead."
        ) from error
    record_event(session, "user_deleted", username=name, source=_SOURCE)
    return f"Deleted {name!r}."


async def list_users(session: AsyncSession) -> str:
    now = now_utc()
    counts = await session.execute(
        select(RefreshSession.user_id, func.count())
        .where(RefreshSession.expires_at > now)
        .group_by(RefreshSession.user_id)
    )
    devices = {user_id: count for user_id, count in counts}
    lines = []
    for user in (await session.scalars(select(User).order_by(User.id))).all():
        flags = [
            "active" if user.is_active else "DEACTIVATED",
            *(["LOCKED"] if user.locked_until and user.locked_until > now else []),
            *(["must-change-password"] if user.must_change_password else []),
            f"devices={devices.get(user.id, 0)}",
        ]
        lines.append(f"{user.username}\t{user.display_name}\t{user.role}\t{' '.join(flags)}")
    return "\n".join(lines) or "No accounts."


async def security_events(session: AsyncSession, limit: int) -> str:
    events = (
        await session.scalars(select(SecurityEvent).order_by(SecurityEvent.id.desc()).limit(limit))
    ).all()
    return (
        "\n".join(
            f"{event.created_at:%Y-%m-%d %H:%M:%S%z}\t{event.event_type}"
            f"\t{event.username}\t{event.source}"
            for event in reversed(events)
        )
        or "No security events."
    )


async def deleted_products(session: AsyncSession) -> str:
    """List soft-deleted products; the one place that opts out of the global filter."""
    products = (
        await session.scalars(
            select(Product)
            .where(Product.deleted_at.is_not(None))
            .order_by(Product.deleted_at.desc())
            .execution_options(include_deleted=True)
        )
    ).all()
    return (
        "\n".join(
            f"{product.id}\t{product.deleted_at:%Y-%m-%d %H:%M:%S%z}\t{product.name}"
            for product in products
        )
        or "No deleted products."
    )


async def restore_product(
    session: AsyncSession, product_id: int, *, actor_id: int | None = None
) -> str:
    from app.core.backup_locks import BackupBusyError, guard_product_write

    try:
        await guard_product_write(session)
    except BackupBusyError:
        raise CommandError("Backup in progress; retry after it finishes.") from None
    product = (
        await session.scalars(
            select(Product)
            .where(Product.id == product_id)
            .with_for_update()
            .execution_options(include_deleted=True)
        )
    ).one_or_none()
    if product is None:
        raise CommandError(f"No product with id {product_id}.")
    if product.deleted_at is None:
        raise CommandError(f"Product {product_id} ({product.name!r}) is not deleted.")
    product.deleted_at = None
    product.updated_at = now_utc()
    session.add(ProductHistory(product_id=product.id, actor_id=actor_id, action="restored"))
    return f"Restored product {product_id} ({product.name!r})."


def _prompt_password() -> str:
    password = getpass.getpass("Password: ")
    if getpass.getpass("Repeat password: ") != password:
        raise CommandError("Passwords do not match.")
    _check_password(password)
    return password


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="manage.py", description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)

    def add(name: str, summary: str, *, username: bool = True) -> argparse.ArgumentParser:
        command = commands.add_parser(name, help=summary)
        if username:
            command.add_argument("username")
        return command

    add("create-developer", "Create a Developer account")
    add("create-super-admin", "Create a Super Admin account")
    add("create-admin", "Create an Admin account")
    add("create-user", "Create an account").add_argument(
        "--role", choices=ACCOUNT_ROLES, default=Role.STAFF
    )
    add("list-users", "List all accounts", username=False)
    add("set-role", "Change an account's role").add_argument("role", choices=ACCOUNT_ROLES)
    add("set-display-name", "Change an account's display name")
    add("deactivate", "Deactivate an account and sign it out")
    add("activate", "Reactivate an account")
    add("reset-password", "Set a temporary password that must be changed at next login")
    add("unlock", "Clear a failed-login lockout")
    add("delete-user", "Delete a mistaken account that has no change history")
    add("security-events", "Show recent security events", username=False).add_argument(
        "--limit", type=int, default=50
    )
    add("deleted-products", "List deleted products that can be restored", username=False)
    add("restore-product", "Restore a deleted product", username=False).add_argument(
        "product_id", type=int
    )
    return parser


def _plan(args: argparse.Namespace) -> Callable[[AsyncSession], Awaitable[str]]:
    """Collect interactive input first, then return the database work to run."""
    command: str = args.command
    if command in ("create-developer", "create-super-admin", "create-admin", "create-user"):
        role = (
            Role.DEVELOPER
            if command == "create-developer"
            else Role.SUPER_ADMIN
            if command == "create-super-admin"
            else Role.ADMIN
            if command == "create-admin"
            else args.role
        )
        display_name = input("Display name: ")
        password = _prompt_password()
        return lambda session: create_user(session, args.username, display_name, password, role)
    if command == "set-display-name":
        display_name = input("Display name: ")
        return lambda session: set_display_name(session, args.username, display_name)
    if command == "reset-password":
        password = _prompt_password()
        return lambda session: reset_password(session, args.username, password)
    if command == "delete-user":
        if input(f"Delete account {args.username!r}? Type 'yes' to confirm: ") != "yes":
            raise CommandError("Cancelled.")
        return lambda session: delete_user(session, args.username)
    if command == "list-users":
        return list_users
    if command == "security-events":
        return lambda session: security_events(session, args.limit)
    if command == "deleted-products":
        return deleted_products
    if command == "restore-product":
        return lambda session: restore_product(session, args.product_id)
    simple: dict[str, Callable[[AsyncSession], Awaitable[str]]] = {
        "set-role": lambda session: set_role(session, args.username, args.role),
        "deactivate": lambda session: set_active(session, args.username, False),
        "activate": lambda session: set_active(session, args.username, True),
        "unlock": lambda session: unlock(session, args.username),
    }
    return simple[command]


async def _run(work: Callable[[AsyncSession], Awaitable[str]]) -> str:
    try:
        async with get_session_factory()() as session:
            message = await work(session)
            await session.commit()
            return message
    finally:
        await dispose_engine()


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    try:
        print(asyncio.run(_run(_plan(args))))
    except CommandError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    except (KeyboardInterrupt, EOFError):
        print("\nCancelled.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
