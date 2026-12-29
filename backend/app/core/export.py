"""Role-aware Excel export for the product list (README §3.1 item 8, D175).

Builds one worksheet per export: Persian headers, right-to-left, Jalali date strings,
and Toman prices with a thousands-separator number format. Hidden fields (D126) are
dropped as whole columns, the same as `product_out`.
"""

from datetime import date
from io import BytesIO
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.worksheet.worksheet import Worksheet

from app.core import jalali
from app.core.policy import Role, hidden_fields
from app.core.prices import numeric_price
from app.models import Product

_PRICE_FORMAT = "#,##0"  # thousands separator; the cell stays a number, not text

# (field, header, is a price column). Price columns get the thousands-separator format;
# the rest (id, name, dates) are left as plain numbers or strings.
_COLUMNS: tuple[tuple[str, str, bool], ...] = (
    ("id", "شناسه", False),
    ("name", "نام", False),
    ("code", "کد", False),
    ("supplier", "تأمین‌کننده", False),
    ("purchase_price", "قیمت خرید", True),
    ("purchase_price_date", "تاریخ خرید", False),
    ("dollar_price", "قیمت دلار", True),
    ("retail_price", "قیمت تک", True),
    ("wholesale_price", "قیمت عمده", True),
)


def _jalali(value: date | None) -> str | None:
    return None if value is None else jalali.to_jalali(value)


def _row(product: Product) -> dict[str, Any]:
    return {
        "id": product.id,
        "name": product.name,
        "code": product.code,
        "supplier": product.supplier,
        "purchase_price": product.purchase_price,
        "purchase_price_date": _jalali(product.purchase_price_date),
        "dollar_price": product.dollar_price,
        "retail_price": product.retail_price,
        "wholesale_price": product.wholesale_price,
    }


def build_workbook(
    products: list[Product], role: Role, *, hidden: frozenset[str] | None = None
) -> bytes:
    """One row per product, columns filtered by `role`'s hidden fields (D126, D175)."""
    hidden = hidden_fields(role) | (hidden or frozenset())
    columns = [column for column in _COLUMNS if column[0] not in hidden]

    workbook = Workbook()
    sheet = workbook.active
    assert isinstance(sheet, Worksheet)  # a freshly created Workbook always has one
    sheet.title = "محصولات (تومان)"
    sheet.sheet_view.rightToLeft = True
    sheet.append([header for _, header, _ in columns])
    for cell in sheet[1]:
        cell.font = Font(bold=True)

    for product in products:
        values = _row(product)
        for field, _, is_price in columns:
            if is_price and values[field] is not None:
                normalized = numeric_price(values[field])
                # Excel only preserves fifteen significant numeric digits.
                if normalized is not None and len(normalized) <= 15:
                    values[field] = int(normalized)
        sheet.append([values[field] for field, _, _ in columns])
        # Free-text codes/names may start with '='; exported inventory is never a formula.
        for cell in sheet[sheet.max_row]:
            if cell.data_type == "f":
                cell.data_type = "s"

    for index, (_, _, is_price) in enumerate(columns, start=1):
        if is_price:
            for (cell,) in sheet.iter_rows(min_col=index, max_col=index, min_row=2):
                cell.number_format = _PRICE_FORMAT if cell.data_type == "n" else "@"

    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
