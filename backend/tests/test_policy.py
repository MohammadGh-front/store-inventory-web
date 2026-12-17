import pytest

from app.core.policy import (
    PERMISSIONS,
    Action,
    HiddenFieldWriteError,
    Role,
    can,
    hidden_fields,
    reject_hidden_writes,
    strip_hidden,
)
from app.core.security import normalize_username, validate_username

PRODUCT = {
    "id": 1,
    "name": "شیر کم چرب",
    "code": "A-100",
    "supplier": "پخش البرز",
    "purchase_price": 40_000,
    "purchase_price_date": "1405-09-08",
    "retail_price": 52_000,
    "wholesale_price": 48_000,
}


def test_every_role_has_a_policy() -> None:
    assert set(PERMISSIONS) == set(Role)
    assert all(hidden_fields(role) is not None for role in Role)


@pytest.mark.parametrize("role", [Role.STAFF, Role.GUEST])
def test_code_and_supplier_never_reach_staff_or_guest(role: Role) -> None:
    visible = strip_hidden(role, PRODUCT)
    assert "code" not in visible
    assert "supplier" not in visible
    assert visible["name"] == PRODUCT["name"]


def test_admin_sees_everything_and_staff_keeps_purchase_price() -> None:
    assert strip_hidden(Role.ADMIN, PRODUCT) == PRODUCT
    assert strip_hidden(Role.STAFF, PRODUCT)["purchase_price"] == 40_000  # D93
    assert "purchase_price" not in strip_hidden(Role.GUEST, PRODUCT)


def test_staff_write_to_hidden_field_is_rejected() -> None:
    reject_hidden_writes(Role.ADMIN, ["name", "code", "supplier"])
    reject_hidden_writes(Role.STAFF, ["name", "retail_price"])
    with pytest.raises(HiddenFieldWriteError) as error:
        reject_hidden_writes(Role.STAFF, ["name", "supplier", "code"])
    assert error.value.fields == ["code", "supplier"]


def test_permission_map() -> None:
    assert all(can(Role.DEVELOPER, action) for action in Action)
    assert not can(Role.ADMIN, Action.BACKUP_MANAGE)
    assert not can(Role.ADMIN, Action.DEVELOPER_MANAGE)
    assert can(Role.STAFF, Action.PRODUCT_DELETE)
    assert can(Role.STAFF, Action.PRODUCT_EXPORT)
    for action in (Action.INCOMPLETE_PRODUCTS, Action.SETTINGS_MANAGE, Action.BACKUP_MANAGE):
        assert not can(Role.STAFF, action)
    assert PERMISSIONS[Role.GUEST] == {Action.CATALOG_READ}


def test_lookalike_usernames_normalize_to_one_form() -> None:
    assert normalize_username("علي") == normalize_username("علی")
    assert normalize_username("كاظم") == normalize_username("کاظم")
    assert normalize_username("Ali") == normalize_username(" a l i ")
    assert normalize_username("انبار۱٢3") == "انبار123"
    assert normalize_username("می‌خواهم") == "میخواهم"  # zero-width non-joiner


def test_username_validation() -> None:
    assert validate_username("Ali.Rezaei_1") == "ali.rezaei_1"
    for bad in ("ab", "a" * 33, "ali@shop", "ali/../x"):
        with pytest.raises(ValueError):
            validate_username(bad)
