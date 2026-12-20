"""Product API: list, detail, create, edit, soft delete, image, and change history.

Role rules come from `app.core.policy`: responses pass through `strip_hidden`, and a
write that names a hidden field is refused as a whole (D126).
"""

from collections.abc import AsyncIterator
from datetime import date, datetime
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import ColumnElement, Select, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from app.api.deps import SessionDep, SettingsDep, api_error, require
from app.core import bale, jalali
from app.core.app_settings import CATALOG_ENABLED, get_flag
from app.core.backup_locks import BackupBusyError, guard_product_write, image_mutation
from app.core.config import Settings
from app.core.export import build_workbook
from app.core.images import (
    MAX_IMAGE_BYTES,
    InvalidImageError,
    image_path,
    remove_image,
    save_image,
)
from app.core.policy import (
    Action,
    HiddenFieldWriteError,
    Role,
    hidden_fields,
    reject_hidden_writes,
    strip_hidden,
)
from app.core.security import now_utc
from app.core.text import normalize_name
from app.models import Product, ProductHistory, User

router = APIRouter(prefix="/api", tags=["products"])

PRICES = ("purchase", "retail", "wholesale")
PAGE_SIZE = 50  # D144
_HISTORY_LIMIT = 200
_MAX_AMOUNT = 10**15  # far above any real price, and well inside BIGINT
_LEGACY_DATES = {"retail_price_date", "wholesale_price_date"}

Reader = Annotated[User, Depends(require(Action.PRODUCT_READ))]
Writer = Annotated[User, Depends(require(Action.PRODUCT_WRITE))]
Deleter = Annotated[User, Depends(require(Action.PRODUCT_DELETE))]
HistoryReader = Annotated[User, Depends(require(Action.HISTORY_READ))]
IncompleteReader = Annotated[User, Depends(require(Action.INCOMPLETE_PRODUCTS))]
Exporter = Annotated[User, Depends(require(Action.PRODUCT_EXPORT))]


async def _image_write(_: Writer, settings: SettingsDep) -> AsyncIterator[None]:
    try:
        async with image_mutation(settings):
            yield
    except BackupBusyError:
        raise api_error(503, "backup_in_progress", retry_after_seconds=30) from None


ImageGuard = Annotated[None, Depends(_image_write)]

_XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


async def _allow_write(session: AsyncSession) -> None:
    try:
        await guard_product_write(session)
    except BackupBusyError:
        raise api_error(503, "backup_in_progress", retry_after_seconds=30) from None


def _xlsx_response(products: list[Product], role: Role) -> Response:
    """The filename carries no role-specific data; the client names the download itself."""
    return Response(content=build_workbook(products, role), media_type=_XLSX_MEDIA_TYPE)


class ProductFields(BaseModel):
    """Editable product fields. Only the fields a request actually sends are applied."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=200)
    code: str | None = None
    supplier: str | None = Field(default=None, max_length=200)
    purchase_price: int | None = Field(default=None, ge=0, le=_MAX_AMOUNT)
    retail_price: int | None = Field(default=None, ge=0, le=_MAX_AMOUNT)
    wholesale_price: int | None = Field(default=None, ge=0, le=_MAX_AMOUNT)
    # Jalali dates such as `1403/08/30`. Omitted or null means "today" for a changed price.
    purchase_price_date: str | None = Field(default=None, max_length=10)
    # Accept legacy clients' sale dates without using or validating them.
    retail_price_date: Any = Field(default=None, exclude=True)
    wholesale_price_date: Any = Field(default=None, exclude=True)
    # Set after the user has seen the duplicate-name warning and chosen to save anyway (D141).
    confirm_duplicate_name: bool = False

    @field_validator("code", mode="before")
    @classmethod
    def legacy_numeric_code(cls, value: Any) -> Any:
        # Existing clients may still send JSON integers; new clients preserve text verbatim.
        return str(value) if type(value) is int else value


class ProductCreate(ProductFields):
    name: str = Field(min_length=1, max_length=200)
    retail_price: int = Field(ge=0, le=_MAX_AMOUNT)


class ProductUpdate(ProductFields):
    # The version the user opened; a stale one means someone else saved first (D143).
    version: int


def _text(value: object) -> str | None:
    """History stores values as text: dates as ISO Gregorian, numbers as digits."""
    if value is None:
        return None
    return value.isoformat() if isinstance(value, date) else str(value)


def _jalali(value: date | None) -> str | None:
    return None if value is None else jalali.to_jalali(value)


def product_out(product: Product, role: Role) -> dict[str, Any]:
    """Serialize a product for `role`; hidden fields are omitted, not nulled."""
    return strip_hidden(
        role,
        {
            "id": product.id,
            "name": product.name,
            "code": product.code,
            "supplier": product.supplier,
            "purchase_price": product.purchase_price,
            "purchase_price_date": _jalali(product.purchase_price_date),
            "retail_price": product.retail_price,
            "wholesale_price": product.wholesale_price,
            "image": f"/api/media/{product.image}" if product.image else None,
            "version": product.version,
            "created_at": product.created_at.isoformat(),
            "updated_at": product.updated_at.isoformat(),
        },
    )


async def _get_product(session: AsyncSession, product_id: int, *, lock: bool = False) -> Product:
    statement = select(Product).where(Product.id == product_id)
    if lock:
        statement = statement.with_for_update()
    product = (await session.scalars(statement)).one_or_none()
    if product is None:  # includes deleted products, through the global filter
        raise api_error(status.HTTP_404_NOT_FOUND, "product_not_found")
    return product


def _record(
    session: AsyncSession,
    product: Product,
    actor: User,
    action: str,
    field: str | None = None,
    old: str | None = None,
    new: str | None = None,
) -> None:
    session.add(
        ProductHistory(
            product_id=product.id,
            actor_id=actor.id,
            action=action,
            field=field,
            old_value=old,
            new_value=new,
        )
    )


async def _apply(
    session: AsyncSession, product: Product, body: ProductFields, role: Role
) -> list[tuple[str, str | None, str | None]]:
    """Validate the sent fields, apply them, and return `(field, old, new)` per change.

    Nothing is modified if any check fails.
    """
    sent = body.model_fields_set - {"version", "confirm_duplicate_name"}
    try:
        reject_hidden_writes(role, sent)
    except HiddenFieldWriteError as error:
        raise api_error(
            status.HTTP_403_FORBIDDEN, "hidden_field_write", fields=error.fields
        ) from error

    values: dict[str, Any] = {}
    if "name" in sent:
        if body.name is None:
            raise api_error(status.HTTP_422_UNPROCESSABLE_CONTENT, "name_required")
        values["name"] = body.name
    if "code" in sent:
        values["code"] = body.code or None
    if "supplier" in sent:
        values["supplier"] = body.supplier or None  # blank counts as not set

    today = jalali.today()
    for price in PRICES:
        amount_field, date_field = f"{price}_price", f"{price}_price_date"
        current = getattr(product, amount_field)
        amount = getattr(body, amount_field) if amount_field in sent else current
        if price != "purchase":
            if price == "retail" and amount is None:
                raise api_error(status.HTTP_422_UNPROCESSABLE_CONTENT, "retail_price_required")
            values[amount_field] = amount
            continue
        given = getattr(body, date_field) if date_field in sent else None
        when: date | None
        if amount is None:
            if given is not None:
                raise api_error(
                    status.HTTP_422_UNPROCESSABLE_CONTENT, "date_without_price", field=date_field
                )
            when = None
        elif given is not None:
            try:
                when = jalali.parse_jalali(given)
            except ValueError:
                raise api_error(
                    status.HTTP_422_UNPROCESSABLE_CONTENT, "invalid_date", field=date_field
                ) from None
            if when > today:  # D145
                raise api_error(
                    status.HTTP_422_UNPROCESSABLE_CONTENT, "future_date", field=date_field
                )
        elif amount != current:
            when = today  # a changed price is dated today unless the user says otherwise
        else:
            when = getattr(product, date_field)
        values[amount_field] = amount
        values[date_field] = when

    if "name" in values:
        normalized = normalize_name(values["name"])
        if normalized != product.name_normalized and not body.confirm_duplicate_name:
            taken = await session.scalar(
                select(Product.id).where(Product.name_normalized == normalized).limit(1)
            )
            if taken is not None:
                raise api_error(status.HTTP_409_CONFLICT, "duplicate_name")
        product.name_normalized = normalized

    changes = []
    for field, value in values.items():
        old = getattr(product, field)
        if old != value:
            changes.append((field, _text(old), _text(value)))
            setattr(product, field, value)
    return changes


def _cursor_id(text: str) -> int:
    """The product id inside a cursor. Anything that cannot be one is a ValueError."""
    if not (text.isascii() and text.isdigit() and len(text) <= 9):
        raise ValueError("Cursor id is not a product id")
    return int(text)


def _parse_cursor(cursor: str) -> tuple[datetime, int]:
    try:
        text, _, product_id = cursor.partition("|")
        moment = datetime.fromisoformat(text)
        if moment.tzinfo is None:
            raise ValueError("Cursor time has no timezone")
        return moment, _cursor_id(product_id)
    except ValueError:
        raise api_error(status.HTTP_422_UNPROCESSABLE_CONTENT, "invalid_cursor") from None


_SEARCH_MAX_LENGTH = 100
_SEARCH_MAX_WORDS = 10
# The database-side twin of `app.core.text.fold` for columns stored as typed: Arabic
# letter forms and Persian/Arabic digits are mapped, and spaces and the zero-width
# non-joiner are removed (characters past the end of the second string are deleted).
_FOLD_FROM = "يىك" + "۰۱۲۳۴۵۶۷۸۹" + "٠١٢٣٤٥٦٧٨٩" + " ‌"
_FOLD_TO = "ییک" + "0123456789" * 2


def _search_conditions(query: str, role: Role) -> list[ColumnElement[bool]]:
    """One condition per word of `query`; a product must satisfy all of them (D21).

    A word matches anywhere inside the name, ignoring spaces, so «کم‌چرب» and «کم چرب»
    find each other (D151). A number also matches a price it equals exactly (D152).
    Fields the role cannot see are never searched (D18), so a search cannot be used
    to probe Code or Supplier.
    """
    hidden = hidden_fields(role)
    if "\x00" in query:
        raise api_error(status.HTTP_422_UNPROCESSABLE_CONTENT, "invalid_text")
    words = normalize_name(query).split()
    name = func.replace(Product.name_normalized, " ", "")
    conditions = []
    for word in words[:_SEARCH_MAX_WORDS]:
        matches: list[ColumnElement[bool]] = [name.contains(word, autoescape=True)]
        if "supplier" not in hidden:
            supplier = func.translate(func.lower(Product.supplier), _FOLD_FROM, _FOLD_TO)
            matches.append(supplier.contains(word, autoescape=True))
        if "code" not in hidden:
            code = func.translate(func.lower(Product.code), _FOLD_FROM, _FOLD_TO)
            matches.append(code.contains(word, autoescape=True))
        number = word.replace(",", "").replace("٬", "")  # typed thousands separators
        if number.isascii() and number.isdigit() and len(number) <= 15:
            exact = tuple(f"{price}_price" for price in PRICES)
            matches += [
                getattr(Product, field) == int(number) for field in exact if field not in hidden
            ]
        conditions.append(or_(*matches))
    return conditions


async def _page(
    session: AsyncSession,
    statement: Select[Product],
    role: Role,
    cursor: str | None,
    limit: int,
) -> dict[str, Any]:
    """Most recently changed first (D142). `next_cursor` loads the following page (D144)."""
    statement = statement.order_by(Product.updated_at.desc(), Product.id.desc())
    if cursor is not None:
        moment, last_id = _parse_cursor(cursor)
        statement = statement.where(
            or_(
                Product.updated_at < moment,
                and_(Product.updated_at == moment, Product.id < last_id),
            )
        )
    products = (await session.scalars(statement.limit(limit + 1))).all()
    page = products[:limit]
    return {
        "items": [product_out(product, role) for product in page],
        "next_cursor": (
            f"{page[-1].updated_at.isoformat()}|{page[-1].id}" if len(products) > limit else None
        ),
    }


@router.get("/products")
async def list_products(
    user: Reader,
    session: SessionDep,
    q: Annotated[str | None, Query(max_length=_SEARCH_MAX_LENGTH)] = None,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = PAGE_SIZE,
) -> dict[str, Any]:
    """`q` narrows the list to products that match every word of the search."""
    role = Role(user.role)
    statement = select(Product)
    if q:
        # ponytail: unindexed substring scan, fine for a single store's catalog.
        # Add a pg_trgm index on the folded name if the product count reaches tens of thousands.
        statement = statement.where(*_search_conditions(q, role))
    return await _page(session, statement, role, cursor, limit)


# Declared before `/products/{product_id}`, which would otherwise take the word as an id.
@router.get("/products/export")
async def export_products(
    user: Exporter,
    session: SessionDep,
    q: Annotated[str | None, Query(max_length=_SEARCH_MAX_LENGTH)] = None,
) -> Response:
    """Every product matching `q`, not only one page (D175). Same role-aware columns as the API."""
    role = Role(user.role)
    statement = select(Product).order_by(Product.updated_at.desc(), Product.id.desc())
    if q:
        statement = statement.where(*_search_conditions(q, role))
    products = list(await session.scalars(statement))
    return _xlsx_response(products, role)


# Declared before `/products/{product_id}`, which would otherwise take the word as an id.
@router.get("/products/incomplete")
async def incomplete_products(
    user: IncompleteReader,
    session: SessionDep,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = PAGE_SIZE,
) -> dict[str, Any]:
    """Products with no Code or no Supplier (D26, D73). `total` counts all of them (D161)."""
    missing = or_(
        Product.code.is_(None),
        func.trim(Product.code) == "",
        Product.supplier.is_(None),
        func.trim(Product.supplier) == "",
    )
    result = await _page(session, select(Product).where(missing), Role(user.role), cursor, limit)
    result["total"] = await session.scalar(select(func.count(Product.id)).where(missing))
    return result


# Declared before `/products/{product_id}`, which would otherwise take the word as an id.
@router.get("/products/incomplete/export")
async def export_incomplete_products(user: IncompleteReader, session: SessionDep) -> Response:
    """Every incomplete product, for the Admin to review offline (D175)."""
    missing = or_(
        Product.code.is_(None),
        func.trim(Product.code) == "",
        Product.supplier.is_(None),
        func.trim(Product.supplier) == "",
    )
    statement = (
        select(Product).where(missing).order_by(Product.updated_at.desc(), Product.id.desc())
    )
    products = list(await session.scalars(statement))
    return _xlsx_response(products, Role(user.role))


_CATALOG_FIELDS = ("id", "name", "image", "retail_price", "wholesale_price")  # D88: exactly these
# PostgreSQL's Persian collation. The database's own order puts «پ» after «ی».
_PERSIAN = "fa-x-icu"


@router.get("/public/products")
async def public_products(
    session: SessionDep,
    q: Annotated[str | None, Query(max_length=_SEARCH_MAX_LENGTH)] = None,
    cursor: str | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = PAGE_SIZE,
) -> dict[str, Any]:
    """The guest catalog: no login (D88), alphabetical by name (D165).

    The Guest role decides what a search may match; the allow-list decides what is returned.
    """
    if not await get_flag(session, CATALOG_ENABLED):
        raise api_error(status.HTTP_404_NOT_FOUND, "catalog_unavailable")  # D164
    name = Product.name_normalized.collate(_PERSIAN)
    statement = select(Product).order_by(name, Product.id)
    if q:
        statement = statement.where(*_search_conditions(q, Role.GUEST))
    if cursor is not None:
        id_text, _, last_name = cursor.partition("|")
        try:
            last_id = _cursor_id(id_text)
        except ValueError:
            raise api_error(status.HTTP_422_UNPROCESSABLE_CONTENT, "invalid_cursor") from None
        statement = statement.where(
            or_(
                name > last_name,
                and_(Product.name_normalized == last_name, Product.id > last_id),
            )
        )
    products = (await session.scalars(statement.limit(limit + 1))).all()
    page = products[:limit]

    def item(product: Product) -> dict[str, Any]:
        visible = product_out(product, Role.GUEST)
        return {field: visible[field] for field in _CATALOG_FIELDS}

    return {
        "items": [item(product) for product in page],
        "next_cursor": (
            f"{page[-1].id}|{page[-1].name_normalized}" if len(products) > limit else None
        ),
    }


@router.post("/products", status_code=status.HTTP_201_CREATED)
async def create_product(
    body: ProductCreate, user: Writer, session: SessionDep, settings: SettingsDep
) -> dict[str, Any]:
    await _allow_write(session)
    role = Role(user.role)
    product = Product(version=1)
    # A new product has no prices yet, so every price that is sent gets a date.
    await _apply(session, product, body, role)
    session.add(product)
    await session.flush()
    _record(session, product, user, "created")
    await bale.enqueue_product_event(session, settings, "product_created", user, product)
    result = product_out(product, role)
    await session.commit()
    return result


@router.get("/products/{product_id}")
async def get_product(product_id: int, user: Reader, session: SessionDep) -> dict[str, Any]:
    return product_out(await _get_product(session, product_id), Role(user.role))


@router.patch("/products/{product_id}")
async def update_product(
    product_id: int,
    body: ProductUpdate,
    user: Writer,
    session: SessionDep,
    settings: SettingsDep,
) -> dict[str, Any]:
    await _allow_write(session)
    role = Role(user.role)
    product = await _get_product(session, product_id, lock=True)
    if product.version != body.version:
        raise api_error(status.HTTP_409_CONFLICT, "version_conflict")
    changes = await _apply(session, product, body, role)
    if changes:
        product.version += 1
        product.updated_at = now_utc()
        for field, old, new in changes:
            _record(session, product, user, "updated", field, old, new)
        await bale.enqueue_product_event(
            session, settings, "product_updated", user, product, changes
        )
    result = product_out(product, role)
    await session.commit()
    return result


@router.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_product(
    product_id: int, user: Deleter, session: SessionDep, settings: SettingsDep
) -> None:
    """Soft delete (D139): the row, image file, and history stay; only the CLI restores."""
    await _allow_write(session)
    product = await _get_product(session, product_id, lock=True)
    product.deleted_at = product.updated_at = now_utc()
    _record(session, product, user, "deleted")
    await bale.enqueue_product_event(session, settings, "product_deleted", user, product)
    await session.commit()


async def _read_image(request: Request) -> bytes:
    """Read the request body, refusing anything over the size limit without buffering it."""
    too_large = api_error(status.HTTP_413_CONTENT_TOO_LARGE, "image_too_large")
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > MAX_IMAGE_BYTES:
        raise too_large
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_IMAGE_BYTES:
            raise too_large
    return bytes(data)


async def _set_image(
    session: AsyncSession,
    settings: Settings,
    product: Product,
    user: User,
    filename: str | None,
    media_dir: Path,
) -> None:
    previous = product.image
    product.image = filename
    product.updated_at = now_utc()
    _record(session, product, user, "updated", "image", previous, filename)
    await bale.enqueue_product_event(
        session, settings, "product_updated", user, product, [("image", previous, filename)]
    )
    await session.commit()
    if previous:
        # The replaced file is no longer referenced by any product; history keeps its name.
        await run_in_threadpool(remove_image, previous, media_dir)


@router.put("/products/{product_id}/image")
async def upload_image(
    product_id: int,
    request: Request,
    user: Writer,
    session: SessionDep,
    settings: SettingsDep,
    _guard: ImageGuard,
) -> dict[str, Any]:
    """The request body is the image file itself (JPEG, PNG, or WebP, at most 5 MB)."""
    await _allow_write(session)
    data = await _read_image(request)
    product = await _get_product(session, product_id, lock=True)
    media_dir = Path(settings.media_dir)
    try:
        filename = await run_in_threadpool(save_image, data, media_dir)
    except InvalidImageError:
        raise api_error(status.HTTP_422_UNPROCESSABLE_CONTENT, "invalid_image") from None
    await _set_image(session, settings, product, user, filename, media_dir)
    return product_out(product, Role(user.role))


@router.delete("/products/{product_id}/image")
async def delete_image(
    product_id: int,
    user: Writer,
    session: SessionDep,
    settings: SettingsDep,
    _guard: ImageGuard,
) -> dict[str, Any]:
    await _allow_write(session)
    product = await _get_product(session, product_id, lock=True)
    if product.image:
        await _set_image(session, settings, product, user, None, Path(settings.media_dir))
    return product_out(product, Role(user.role))


@router.get("/products/{product_id}/history")
async def product_history(
    product_id: int, user: HistoryReader, session: SessionDep
) -> list[dict[str, Any]]:
    """Newest first. Entries for fields the role cannot see are left out entirely (D70)."""
    product = await _get_product(session, product_id)
    statement = (
        select(ProductHistory, User.display_name)
        .outerjoin(User, User.id == ProductHistory.actor_id)
        .where(ProductHistory.product_id == product.id)
        .order_by(ProductHistory.id.desc())
        # ponytail: newest 200 entries, no paging. Add a cursor if a product outgrows it.
        .limit(_HISTORY_LIMIT)
    )
    hidden = sorted(hidden_fields(Role(user.role)) | _LEGACY_DATES)
    if hidden:
        statement = statement.where(
            or_(ProductHistory.field.is_(None), ProductHistory.field.not_in(hidden))
        )

    def shown(field: str | None, value: str | None) -> str | None:
        if value is not None and field is not None and field.endswith("_date"):
            return jalali.to_jalali(date.fromisoformat(value))
        return value

    return [
        {
            "id": entry.id,
            "action": entry.action,
            "field": entry.field,
            "old_value": shown(entry.field, entry.old_value),
            "new_value": shown(entry.field, entry.new_value),
            "actor": actor,  # display name; null for the Developer CLI
            "created_at": entry.created_at.isoformat(),
        }
        for entry, actor in await session.execute(statement)
    ]


@router.get("/media/{filename}")
def media(filename: str, settings: SettingsDep) -> FileResponse:
    """Product images are public (the guest catalog shows them); names are unguessable."""
    path = image_path(filename, Path(settings.media_dir))
    if path is None:
        raise api_error(status.HTTP_404_NOT_FOUND, "not_found")
    return FileResponse(
        path,
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
