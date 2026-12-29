"""Central RBAC and field-visibility policy (README §7).

Every permission and hidden-field decision goes through this module. Do not write
inline `if role == ...` checks elsewhere; add an action or a field here instead.
"""

from collections.abc import Iterable, Mapping
from enum import StrEnum
from typing import Any


class Role(StrEnum):
    DEVELOPER = "developer"
    SUPER_ADMIN = "super_admin"
    ADMIN = "admin"
    STAFF = "staff"
    GUEST = "guest"  # unauthenticated; never stored on an account


ACCOUNT_ROLES = (Role.DEVELOPER, Role.SUPER_ADMIN, Role.ADMIN, Role.STAFF)


class Action(StrEnum):
    DEVELOPER_MANAGE = "developer:manage"
    ACCOUNT_MANAGE = "account:manage"
    CATALOG_READ = "catalog:read"
    PRODUCT_READ = "product:read"
    PRODUCT_WRITE = "product:write"
    PRODUCT_DELETE = "product:delete"
    PRODUCT_EXPORT = "product:export"
    HISTORY_READ = "history:read"
    INCOMPLETE_PRODUCTS = "product:incomplete"
    SETTINGS_MANAGE = "settings:manage"
    BACKUP_MANAGE = "backup:manage"


_STAFF_ACTIONS = frozenset(
    {
        Action.CATALOG_READ,
        Action.PRODUCT_READ,
        Action.PRODUCT_WRITE,
        Action.PRODUCT_DELETE,
        Action.PRODUCT_EXPORT,
        Action.HISTORY_READ,
    }
)

_ADMIN_ACTIONS = _STAFF_ACTIONS | {Action.INCOMPLETE_PRODUCTS, Action.SETTINGS_MANAGE}

PERMISSIONS: Mapping[Role, frozenset[Action]] = {
    Role.DEVELOPER: frozenset(Action),
    Role.SUPER_ADMIN: _ADMIN_ACTIONS | {Action.ACCOUNT_MANAGE},
    Role.ADMIN: _ADMIN_ACTIONS,
    Role.STAFF: _STAFF_ACTIONS,
    Role.GUEST: frozenset({Action.CATALOG_READ}),
}

# Fields a role must never read, write, search, export, or see in history.
_SENSITIVE = frozenset({"code", "supplier", "dollar_price"})
HIDDEN_FIELDS: Mapping[Role, frozenset[str]] = {
    Role.DEVELOPER: frozenset(),
    Role.SUPER_ADMIN: frozenset(),
    Role.ADMIN: frozenset(),
    Role.STAFF: _SENSITIVE,
    # The public catalog additionally uses an exact allow-list schema (D88).
    Role.GUEST: _SENSITIVE | {"purchase_price", "purchase_price_date"},
}


class HiddenFieldWriteError(Exception):
    def __init__(self, fields: Iterable[str]) -> None:
        self.fields = sorted(fields)
        super().__init__(f"Fields not writable for this role: {', '.join(self.fields)}")


def can(role: Role, action: Action) -> bool:
    return action in PERMISSIONS[role]


def hidden_fields(role: Role) -> frozenset[str]:
    return HIDDEN_FIELDS[role]


def strip_hidden(
    role: Role, data: Mapping[str, Any], *, hidden: frozenset[str] | None = None
) -> dict[str, Any]:
    """Drop hidden fields from outgoing data (responses, export rows, history, messages)."""
    hidden = HIDDEN_FIELDS[role] | (hidden or frozenset())
    return {key: value for key, value in data.items() if key not in hidden}


def reject_hidden_writes(
    role: Role, fields: Iterable[str], *, hidden: frozenset[str] | None = None
) -> None:
    """Refuse a whole write that names any hidden field (D126)."""
    blocked = (HIDDEN_FIELDS[role] | (hidden or frozenset())).intersection(fields)
    if blocked:
        raise HiddenFieldWriteError(blocked)


def is_developer(role: str) -> bool:
    return role == Role.DEVELOPER
