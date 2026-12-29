"""Normalize only for presentation/search; persisted price strings remain unchanged."""

from app.core.text import fold


def numeric_price(value: str | int) -> str | None:
    normalized = fold(str(value)).replace(",", "").replace("٬", "")
    normalized = "".join(normalized.split())
    if normalized.isascii() and normalized.isdigit():
        return normalized.lstrip("0") or "0"
    return None


def display_price(value: str | int | None) -> str:
    if value is None:
        return "—"
    number = numeric_price(value)
    if number is None:
        return str(value)
    # Group without int conversion or digit-count limits.
    first = len(number) % 3 or 3
    return ",".join([number[:first], *[number[i : i + 3] for i in range(first, len(number), 3)]])
