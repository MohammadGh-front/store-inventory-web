"""One definition for incomplete-product browsing, exports and dashboard counts."""

from typing import Literal

from sqlalchemy import func, or_
from sqlalchemy.sql.elements import ColumnElement

from app.models import Product

IncompleteReason = Literal["price", "code", "supplier", "image"]


def incomplete_condition(reason: IncompleteReason = "price") -> ColumnElement[bool]:
    if reason == "price":
        return or_(
            Product.purchase_price.is_(None),
            Product.retail_price.is_(None),
            Product.wholesale_price.is_(None),
        )
    column = {"code": Product.code, "supplier": Product.supplier, "image": Product.image}[reason]
    return or_(column.is_(None), func.trim(column) == "")
