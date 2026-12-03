"""Jalali (Persian calendar) dates at the API boundary; the database stores Gregorian dates."""

import re
from datetime import date, datetime, timedelta, timezone

import jdatetime

from app.core.text import fold

# ponytail: fixed offset. Iran has had no daylight saving since 2022; use zoneinfo if it returns.
TEHRAN = timezone(timedelta(hours=3, minutes=30))
_PATTERN = re.compile(r"([0-9]{4})[/-]([0-9]{1,2})[/-]([0-9]{1,2})")


def today() -> date:
    """Today's date in the store's timezone, as a Gregorian date."""
    return datetime.now(TEHRAN).date()


def parse_jalali(text: str) -> date:
    """Parse `1403/08/30` (Persian or Latin digits, `/` or `-`). Raises ValueError if invalid."""
    match = _PATTERN.fullmatch(fold(text).strip())
    if match is None:
        raise ValueError(f"Not a Jalali date: {text!r}")
    year, month, day = (int(part) for part in match.groups())
    gregorian: date = jdatetime.date(year, month, day).togregorian()
    return gregorian


def to_jalali(value: date) -> str:
    converted = jdatetime.date.fromgregorian(date=value)
    return f"{converted.year:04d}/{converted.month:02d}/{converted.day:02d}"


def now_text() -> str:
    """Now, in the store's timezone, as `1405/09/12 14:30` for a Bale message."""
    moment = datetime.now(TEHRAN)
    return f"{to_jalali(moment.date())} {moment.hour:02d}:{moment.minute:02d}"
