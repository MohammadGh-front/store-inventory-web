"""Validated public shop information; never return operational settings or secrets."""

import json
import re
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.app_settings import get_text

KEY = "catalog_contacts"


class Contacts(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(default="کاتالوگ محصولات", min_length=1, max_length=100)
    store_title: str = Field(default="فروشگاه آنلاین خرازی آذین", min_length=1, max_length=100)
    description: str = Field(
        default=(
            "خرازی آذین | فروش انواع دکمه، زیپ، قیچی و سایر ابزارآلات خیاطی — خرید آنلاین و حضوری"
        ),
        max_length=600,
    )
    address: str = Field(default="بازار ۱۵ خرداد، سرای حاج حسن، راهرو دوم", max_length=300)
    phones: list[str] = Field(
        default_factory=lambda: ["۰۲۱-۵۵۵۹۴۷۲۱", "۰۹۳۵۸۰۹۲۶۰۹", "۰۹۱۲۳۰۴۲۶۱۷"], max_length=5
    )
    instagram_url: str = Field(default="https://www.instagram.com/kharazi.azzin", max_length=300)
    bale_url: str = Field(default="https://ble.ir/kharazi_azin", max_length=300)

    @field_validator("phones")
    @classmethod
    def phone_numbers(cls, values: list[str]) -> list[str]:
        cleaned = [value.strip() for value in values if value.strip()]
        if any(
            not re.fullmatch(r"\+?[0-9۰-۹٠-٩ ()-]{7,24}", value)
            or not 7 <= len(re.sub(r"\D", "", value)) <= 15
            for value in cleaned
        ):
            raise ValueError("Invalid phone number")
        return cleaned

    @field_validator("instagram_url", "bale_url")
    @classmethod
    def safe_links(cls, value: str) -> str:
        if value:
            url = urlsplit(value)
            if (
                url.scheme != "https"
                or not url.hostname
                or url.username
                or url.password
                or any(ord(char) < 33 for char in value)
            ):
                raise ValueError("Expected a public HTTPS link")
        return value


async def read_contacts(session: AsyncSession) -> dict[str, object]:
    value = await get_text(session, KEY)
    try:
        return Contacts.model_validate(json.loads(value) if value else {}).model_dump()
    except (ValueError, ValidationError):
        return Contacts().model_dump()
