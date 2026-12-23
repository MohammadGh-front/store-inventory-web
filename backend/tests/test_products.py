from datetime import date, timedelta
from io import BytesIO
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from PIL import Image
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

import manage
from app.core import jalali
from app.core.images import MAX_IMAGE_BYTES
from app.models import Product
from tests.conftest import Database, device, login

PRODUCTS = "/api/products"
NAME = "شیر کم چرب"
SECRET_CODE = "987654321"
SECRET_SUPPLIER = "پخش البرز"


def today() -> str:
    return jalali.to_jalali(jalali.today())


def create(client: TestClient, **fields: Any) -> dict[str, Any]:
    response = client.post(PRODUCTS, json={"name": NAME, "retail_price": 52000, **fields})
    assert response.status_code == 201, response.text
    product: dict[str, Any] = response.json()
    return product


def patch(client: TestClient, product_id: int, **fields: Any) -> httpx.Response:
    response: httpx.Response = client.patch(f"{PRODUCTS}/{product_id}", json=fields)
    return response


def error_code(response: httpx.Response) -> str:
    code: str = response.json()["detail"]["code"]
    return code


def picture(width: int, height: int, kind: str = "PNG", mode: str = "RGB") -> bytes:
    buffer = BytesIO()
    Image.new(mode, (width, height)).save(buffer, kind)
    return buffer.getvalue()


def test_jalali_conversion() -> None:
    assert jalali.parse_jalali("1403/12/30") == date(2025, 3, 20)  # leap-year day
    assert jalali.parse_jalali(" ۱۴۰۴-۱-۱ ") == date(2025, 3, 21)
    assert jalali.to_jalali(date(2026, 3, 21)) == "1405/01/01"
    for bad in ("1404/12/30", "1403/13/01", "2025-03-20x", "", "۱۴۰۳"):
        with pytest.raises(ValueError):
            jalali.parse_jalali(bad)


def test_create_and_read_follow_the_role(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    db.make_user("ali", "staff")
    assert client.get(PRODUCTS).status_code == 401

    login(client, "boss")
    created = create(client, code=SECRET_CODE, supplier=SECRET_SUPPLIER, purchase_price=40000)
    assert created == {
        "id": 1,
        "name": NAME,
        "code": SECRET_CODE,
        "supplier": SECRET_SUPPLIER,
        "purchase_price": "40000",
        "dollar_price": None,
        "purchase_price_date": today(),
        "retail_price": "52000",
        "wholesale_price": None,  # optional prices stay empty, with no date (D140)
        "image": None,
        "version": 1,
        "created_at": created["created_at"],
        "updated_at": created["updated_at"],
    }
    assert client.get(f"{PRODUCTS}/1").json() == created

    login(client, "ali")
    for response in (client.get(f"{PRODUCTS}/1"), client.get(PRODUCTS)):
        assert response.status_code == 200
        assert str(SECRET_CODE) not in response.text
        assert SECRET_SUPPLIER not in response.text
    seen = client.get(f"{PRODUCTS}/1").json()
    assert "code" not in seen
    assert "supplier" not in seen
    assert seen["purchase_price"] == "40000"  # D93
    assert client.get(f"{PRODUCTS}/999").status_code == 404


def test_staff_writes_to_code_or_supplier_are_rejected_whole(
    client: TestClient, db: Database
) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")

    refused = client.post(PRODUCTS, json={"name": NAME, "retail_price": 1, "code": 5})
    assert refused.status_code == 403
    assert refused.json() == {"detail": {"code": "hidden_field_write", "fields": ["code"]}}
    assert client.get(PRODUCTS).json()["items"] == []

    product = create(client)
    refused = patch(client, product["id"], version=1, name="ماست", supplier=None)
    assert refused.status_code == 403
    assert refused.json()["detail"]["fields"] == ["supplier"]
    assert client.get(f"{PRODUCTS}/{product['id']}").json() == product  # nothing was saved

    async def stored(session: AsyncSession) -> Product:
        return (await session.scalars(select(Product))).one()

    row = db.run(stored)
    assert row.code is None
    assert row.supplier is None


def test_only_purchase_price_has_an_active_date(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    product = create(
        client,
        purchase_price=40000,
        purchase_price_date="1402/01/15",
        retail_price_date="۱۴۰۲-۰۱-۲۰",
    )
    assert product["purchase_price_date"] == "1402/01/15"
    assert "retail_price_date" not in product

    changed = patch(client, 1, version=1, retail_price=55000).json()
    assert "retail_price_date" not in changed
    assert changed["purchase_price_date"] == "1402/01/15"  # untouched price keeps its date
    assert changed["version"] == 2

    dated = patch(
        client, 1, version=2, wholesale_price=48000, wholesale_price_date="1403/12/30"
    ).json()
    assert "wholesale_price_date" not in dated

    cleared = patch(client, 1, version=3, purchase_price=None).json()
    assert cleared["purchase_price"] is None
    assert cleared["purchase_price_date"] is None

    tomorrow = jalali.to_jalali(jalali.today() + timedelta(days=1))
    rejected: list[tuple[dict[str, Any], str]] = [
        ({"purchase_price": 20, "purchase_price_date": "1404/12/30"}, "invalid_date"),
        ({"purchase_price": 20, "purchase_price_date": "yesterday"}, "invalid_date"),
        ({"purchase_price": 20, "purchase_price_date": tomorrow}, "future_date"),
        ({"purchase_price_date": "1402/01/15"}, "date_without_price"),
        ({"retail_price": None}, "retail_price_required"),
        ({"name": None}, "name_required"),
    ]
    for fields, code in rejected:
        response = patch(client, 1, version=4, **fields)
        assert response.status_code == 422, fields
        assert error_code(response) == code
    assert client.get(f"{PRODUCTS}/1").json() == cleared

    assert patch(client, 1, version=4, retail_price_date=today()).status_code == 200
    # Ignored legacy dates do not create an edit; a newly entered purchase does.
    purchased = patch(client, 1, version=4, purchase_price=25).json()
    assert purchased["purchase_price_date"] == today()
    assert purchased["version"] == 5
    invalid: dict[str, Any]
    for invalid in ({"retail_price": {}}, {"retail_price": None}, {"name": " "}, {"stock": 3}):
        body: dict[str, Any] = {"name": "x", "retail_price": 5, **invalid}
        assert client.post(PRODUCTS, json=body).status_code == 422, invalid


def test_history_hides_code_and_supplier_changes_from_staff(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    db.make_user("ali", "staff")
    login(client, "boss")
    create(client, code=1)
    assert (
        patch(
            client,
            1,
            version=1,
            name="شیر پرچرب",
            code=SECRET_CODE,
            supplier=SECRET_SUPPLIER,
            retail_price=55000,
        ).status_code
        == 200
    )
    login(client, "ali")
    assert patch(client, 1, version=2, wholesale_price=48000).status_code == 200

    response = client.get(f"{PRODUCTS}/1/history")
    assert str(SECRET_CODE) not in response.text
    assert SECRET_SUPPLIER not in response.text
    entries = {entry["field"]: entry for entry in response.json()}
    assert set(entries) == {None, "name", "retail_price", "wholesale_price"}
    assert entries[None]["action"] == "created"
    assert entries["name"] | {"id": 0, "created_at": ""} == {
        "id": 0,
        "action": "updated",
        "field": "name",
        "old_value": NAME,
        "new_value": "شیر پرچرب",
        "actor": "نام boss",
        "created_at": "",
    }
    assert entries["wholesale_price"]["actor"] == "نام ali"
    assert [entry["id"] for entry in response.json()] == sorted(
        (entry["id"] for entry in response.json()), reverse=True
    )

    login(client, "boss")
    full = {entry["field"]: entry for entry in client.get(f"{PRODUCTS}/1/history").json()}
    assert set(full) == set(entries) | {"code", "supplier"}
    assert (full["code"]["old_value"], full["code"]["new_value"]) == ("1", str(SECRET_CODE))
    assert full["supplier"]["new_value"] == SECRET_SUPPLIER


def test_a_stale_save_is_refused(client: TestClient, db: Database) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    create(client)

    assert patch(client, 1, version=1, retail_price=60000).json()["version"] == 2
    stale = patch(client, 1, version=1, retail_price=70000)
    assert stale.status_code == 409
    assert stale.json() == {"detail": {"code": "version_conflict"}}
    assert client.get(f"{PRODUCTS}/1").json()["retail_price"] == "60000"

    # Saving without changing anything is not an edit.
    assert patch(client, 1, version=2, retail_price=60000).json()["version"] == 2
    assert len(client.get(f"{PRODUCTS}/1/history").json()) == 2


def test_duplicate_names_warn_then_allow(client: TestClient, db: Database) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    create(client, name="شير  كم چرب")  # Arabic letter forms and a double space

    warned = client.post(PRODUCTS, json={"name": NAME, "retail_price": 1})
    assert warned.status_code == 409
    assert warned.json() == {"detail": {"code": "duplicate_name"}}
    assert len(client.get(PRODUCTS).json()["items"]) == 1
    assert create(client, confirm_duplicate_name=True)["id"] == 2

    other = create(client, name="ماست")
    assert error_code(patch(client, other["id"], version=1, name=NAME)) == "duplicate_name"
    renamed = patch(client, other["id"], version=1, name=NAME, confirm_duplicate_name=True)
    assert renamed.status_code == 200

    # Re-spelling a product's own name is not a duplicate of itself.
    assert patch(client, 1, version=1, name=NAME).status_code == 200

    # A deleted product does not hold on to its name.
    cheese = create(client, name="پنیر")
    assert client.delete(f"{PRODUCTS}/{cheese['id']}").status_code == 204
    create(client, name="پنیر")


def test_delete_hides_the_product_everywhere_and_the_cli_restores_it(
    client: TestClient, db: Database
) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    create(client)
    url = f"{PRODUCTS}/1"
    uploaded = client.put(f"{url}/image", content=picture(20, 20))
    image_file = Path(db.settings.media_dir) / uploaded.json()["image"].rsplit("/", 1)[1]

    assert client.delete(url).status_code == 204

    assert client.get(PRODUCTS).json()["items"] == []
    for response in (
        client.get(url),
        client.get(f"{url}/history"),
        patch(client, 1, version=1, retail_price=1),
        client.put(f"{url}/image", content=picture(20, 20)),
        client.delete(url),
    ):
        assert response.status_code == 404
        assert error_code(response) == "product_not_found"

    # The global filter hides the row from every ordinary query; only an explicit
    # opt-out sees it. The row and its image file are still there.
    async def products(session: AsyncSession, **options: Any) -> list[Product]:
        statement = select(Product).execution_options(**options)
        return list((await session.scalars(statement)).all())

    async def count(session: AsyncSession) -> int | None:
        return await session.scalar(select(func.count(Product.id)))

    assert db.run(products) == []
    assert db.run(count) == 0
    (kept,) = db.run(lambda session: products(session, include_deleted=True))
    assert kept.deleted_at is not None
    assert image_file.is_file()

    assert NAME in db.run(manage.deleted_products)
    assert db.run(lambda session: manage.restore_product(session, 1)).startswith("Restored")

    assert client.get(url).json()["image"] == uploaded.json()["image"]
    history = client.get(f"{url}/history").json()
    assert [entry["action"] for entry in history] == ["restored", "deleted", "updated", "created"]
    assert history[0]["actor"] is None  # the Developer CLI
    assert db.run(manage.deleted_products) == "No deleted products."
    with pytest.raises(manage.CommandError, match="not deleted"):
        db.run(lambda session: manage.restore_product(session, 1))
    with pytest.raises(manage.CommandError, match="No product"):
        db.run(lambda session: manage.restore_product(session, 999))


def test_list_is_recent_first_and_pages_with_a_cursor(client: TestClient, db: Database) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    for number in range(1, 6):
        create(client, name=f"محصول {number}")

    def page(**params: Any) -> tuple[list[int], str | None]:
        body = client.get(PRODUCTS, params=params).json()
        return [item["id"] for item in body["items"]], body["next_cursor"]

    first, cursor = page(limit=2)
    second, cursor = page(limit=2, cursor=cursor)
    third, end = page(limit=2, cursor=cursor)
    assert (first, second, third, end) == ([5, 4], [3, 2], [1], None)
    assert page() == ([5, 4, 3, 2, 1], None)

    patch(client, 2, version=1, retail_price=1)
    assert page()[0] == [2, 5, 4, 3, 1]  # an edit moves the product to the top (D142)

    assert error_code(client.get(PRODUCTS, params={"cursor": "nonsense"})) == "invalid_cursor"
    assert client.get(PRODUCTS, params={"limit": 0}).status_code == 422
    assert client.get(PRODUCTS, params={"limit": 101}).status_code == 422


def test_search_matches_names_and_exact_prices(client: TestClient, db: Database) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    milk = create(client, name="شیر کم‌چرب ۲۰۰ گرمی", retail_price=52000)["id"]
    cheese = create(client, name="پنیر لیقوان Tabriz", retail_price=200, wholesale_price=180)["id"]
    percent = create(client, name="ماست 100% طبیعی", retail_price=520000)["id"]
    gone = create(client, name="شیر کاکائو", retail_price=1)["id"]
    assert client.delete(f"{PRODUCTS}/{gone}").status_code == 204

    def found(q: str) -> list[int]:
        response = client.get(PRODUCTS, params={"q": q})
        assert response.status_code == 200, response.text
        return sorted(item["id"] for item in response.json()["items"])

    everything = [milk, cheese, percent]
    assert found("") == everything
    assert found("   ") == everything
    assert found("شیر شیر") == [milk]  # the deleted product is not found
    assert found("یقو پنیر") == [cheese]  # anywhere inside the name (D151)
    assert found("چرب شیر") == [milk]  # every word, in any order (D21)
    assert found("شیر پنیر") == []
    # Look-alike spellings: Arabic letters, half-space or space or nothing, digits, case.
    assert found("شير كم چرب") == [milk]
    assert found("کمچرب شیر") == [milk]
    assert found("کم‌چرب شیر") == [milk]
    assert found("TABRIZ پنیر") == [cheese]
    # A number matches a price only when equal, and a number inside a name (D152).
    assert found("۲۰۰ ۲۰۰") == [milk, cheese]
    assert found("52000 شیر") == [milk]
    assert found("52,000 شیر") == [milk]
    assert found("5200 شیر") == []
    assert found("180 پنیر") == [cheese]
    # The search text is data, not a pattern.
    assert found("100% طبیعی") == [percent]
    assert found("% طبیعی") == [percent]
    assert found("_ طبیعی") == []

    assert client.get(PRODUCTS, params={"q": "x" * 101}).status_code == 422


def test_search_never_reaches_fields_the_role_cannot_see(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    db.make_user("ali", "staff")
    login(client, "boss")
    create(client, code=SECRET_CODE, supplier=SECRET_SUPPLIER)
    create(client, name="پنیر", retail_price=1)

    def found(q: str) -> list[int]:
        return [item["id"] for item in client.get(PRODUCTS, params={"q": q}).json()["items"]]

    hidden_searches = (
        f"{SECRET_CODE} شیر",
        SECRET_SUPPLIER,
        "البرز شیر",
        "پخش‌البرز شیر",
        "شیر البرز",
        "98765432 شیر",
    )
    for q in hidden_searches:
        assert found(q) == [1], q
    assert found("98765432 شیر") == [1]  # free-text Code supports partial matching

    login(client, "ali")
    for q in hidden_searches:
        assert found(q) == [], q
    assert found("شیر شیر") == [1]


def test_text_the_database_cannot_store_is_refused_not_a_server_error(
    client: TestClient, db: Database
) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    nul = "شیر\x00"
    for response in (
        client.get(PRODUCTS, params={"q": nul}),
        client.post(PRODUCTS, json={"name": nul, "retail_price": 1}),
        client.post("/api/auth/login", json={"username": nul, "password": "x" * 12}),
    ):
        assert response.status_code == 422, response.text
        assert error_code(response) == "invalid_text"
    assert client.get(PRODUCTS).json()["items"] == []  # and the connection still works


def test_search_pages_with_the_cursor(client: TestClient, db: Database) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    for number in range(1, 4):
        create(client, name=f"شیر {number}")
        create(client, name=f"پنیر {number}")

    first = client.get(PRODUCTS, params={"q": "شیر شیر", "limit": 2}).json()
    rest = client.get(
        PRODUCTS, params={"q": "شیر شیر", "limit": 2, "cursor": first["next_cursor"]}
    ).json()
    assert [item["id"] for item in first["items"]] == [5, 3]
    assert [item["id"] for item in rest["items"]] == [1]
    assert rest["next_cursor"] is None


def test_incomplete_products_are_admin_only_and_leave_once_completed(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    db.make_user("ali", "staff")
    incomplete = f"{PRODUCTS}/incomplete"
    assert client.get(incomplete).status_code == 401

    login(client, "ali")
    neither = create(client, name="بدون هیچ‌کدام")["id"]  # Staff products start incomplete (D25)
    gone = create(client, name="حذف‌شده")["id"]
    assert client.delete(f"{PRODUCTS}/{gone}").status_code == 204
    refused = client.get(incomplete)
    assert refused.status_code == 403
    assert "items" not in refused.text

    login(client, "boss")
    create(client, name="کامل", code=1, supplier=SECRET_SUPPLIER)
    no_code = create(client, name="بدون کد", supplier=SECRET_SUPPLIER)["id"]
    no_supplier = create(client, name="بدون تأمین‌کننده", code=2)["id"]
    blank = create(client, name="تأمین‌کننده خالی", code=3, supplier="x")["id"]

    async def blank_supplier(session: AsyncSession) -> None:  # the API itself stores no blanks
        await session.execute(update(Product).where(Product.id == blank).values(supplier="  "))

    db.run(blank_supplier)

    def listed(reason: str = "code", **params: Any) -> tuple[list[int], int, str | None]:
        body = client.get(incomplete, params={"reason": reason, **params}).json()
        return [item["id"] for item in body["items"]], body["total"], body["next_cursor"]

    # Recently changed first, like the product list; deleted products are left out.
    assert listed() == ([no_code, neither], 2, None)
    assert listed("supplier") == ([blank, no_supplier, neither], 3, None)
    first, total, cursor = listed(limit=1)
    assert (first, total) == ([no_code], 2)
    assert listed(limit=1, cursor=cursor) == ([neither], 2, None)

    assert patch(client, no_code, version=1, code=77).status_code == 200
    assert patch(client, neither, version=1, code=78).status_code == 200  # still no supplier
    assert listed() == ([], 0, None)
    assert listed("supplier") == ([neither, blank, no_supplier], 3, None)


def test_image_upload_replace_and_remove(client: TestClient, db: Database) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    create(client)
    url = f"{PRODUCTS}/1/image"
    media_dir = Path(db.settings.media_dir)

    uploaded = client.put(url, content=picture(2400, 1200))
    assert uploaded.status_code == 200
    first = uploaded.json()["image"]
    assert first.startswith("/api/media/")
    assert uploaded.json()["version"] == 1  # an image change does not block open edit forms

    session_cookies = device(client)
    client.cookies = httpx.Cookies()  # images are public: the guest catalog shows them
    served = client.get(first)
    client.cookies = session_cookies
    assert served.status_code == 200
    assert served.headers["content-type"] == "image/webp"
    assert "immutable" in served.headers["cache-control"]
    with Image.open(BytesIO(served.content)) as stored:
        assert stored.format == "WEBP"
        assert stored.size == (1080, 540)

    second = client.put(url, content=picture(30, 30, "JPEG")).json()["image"]
    assert second != first
    assert client.get(first).status_code == 404  # the replaced file is removed
    assert (media_dir / second.rsplit("/", 1)[1]).is_file()

    rejected = [
        (b"not an image", 422, "invalid_image"),
        (picture(10, 10, "GIF"), 422, "invalid_image"),
        (picture(8000, 8000, mode="1"), 422, "invalid_image"),  # too many pixels
        (b"\0" * (MAX_IMAGE_BYTES + 1), 413, "image_too_large"),
    ]
    for content, status_code, code in rejected:
        response = client.put(url, content=content)
        assert (response.status_code, error_code(response)) == (status_code, code)
    assert client.get(f"{PRODUCTS}/1").json()["image"] == second

    for name in ("..%2F..%2Fetc%2Fpasswd", "notes.txt", "a" * 32 + ".webp"):
        assert client.get(f"/api/media/{name}").status_code == 404

    assert client.delete(url).json()["image"] is None
    assert client.get(second).status_code == 404
    assert client.delete(url).status_code == 200  # removing a missing image is harmless
    image_changes = [
        (entry["old_value"] is None, entry["new_value"] is None)
        for entry in client.get(f"{PRODUCTS}/1/history").json()
        if entry["field"] == "image"
    ]
    assert image_changes == [(False, True), (False, False), (True, False)]


def test_an_account_with_change_history_cannot_be_deleted(client: TestClient, db: Database) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    create(client)

    with pytest.raises(manage.CommandError, match="change history"):
        db.run(lambda session: manage.delete_user(session, "ali"))
    assert db.user("ali").is_active


_XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def workbook_rows(response: httpx.Response) -> list[tuple[object, ...]]:
    """Every row of the first sheet, header included, as plain Python values."""
    sheet = load_workbook(BytesIO(response.content)).active
    assert sheet is not None
    return [tuple(cell.value for cell in row) for row in sheet.iter_rows()]


def test_export_includes_every_matching_product_not_only_one_page(
    client: TestClient, db: Database
) -> None:
    db.make_user("boss", "admin")
    login(client, "boss")
    for name in ("شیر کم چرب", "شیر پرچرب", "ماست"):
        create(client, name=name, code=1, supplier=SECRET_SUPPLIER)

    everything = client.get(f"{PRODUCTS}/export")
    assert everything.status_code == 200
    assert everything.headers["content-type"] == _XLSX_MEDIA_TYPE
    rows = workbook_rows(everything)
    assert rows[0][:4] == ("شناسه", "نام", "کد", "تأمین‌کننده")
    assert len(rows) == 4  # header + all three, although the API page size is smaller

    milk_only = client.get(f"{PRODUCTS}/export", params={"q": "شیر شیر"})
    assert len(workbook_rows(milk_only)) == 3  # header + the two «شیر» products


def test_staff_export_omits_code_and_supplier_columns(client: TestClient, db: Database) -> None:
    db.make_user("ali", "staff")
    login(client, "ali")
    create(client, name=NAME)

    rows = workbook_rows(client.get(f"{PRODUCTS}/export"))
    assert rows[0] == (
        "شناسه",
        "نام",
        "قیمت خرید",
        "تاریخ خرید",
        "قیمت تک",
        "قیمت عمده",
    )
    assert SECRET_CODE not in rows[1]
    assert SECRET_SUPPLIER not in rows[1]


def test_incomplete_products_export_is_admin_only(client: TestClient, db: Database) -> None:
    db.make_user("boss", "admin")
    db.make_user("ali", "staff")
    export_url = f"{PRODUCTS}/incomplete/export"
    assert client.get(export_url).status_code == 401

    login(client, "ali")
    assert client.get(export_url).status_code == 403

    login(client, "boss")
    create(client, name="کامل", code=1, supplier=SECRET_SUPPLIER)
    create(client, name="بدون کد", supplier=SECRET_SUPPLIER)

    rows = workbook_rows(client.get(export_url, params={"reason": "code"}))
    assert len(rows) == 2  # header + the one incomplete product only
    assert rows[1][1] == "بدون کد"
