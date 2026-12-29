from fastapi.testclient import TestClient

from tests.conftest import Database, login
from tests.test_products import create, workbook_rows


def test_generic_search_keeps_private_fields_role_filtered_in_name_sort_and_export(
    client: TestClient, db: Database
) -> None:
    for username, role in (("owner", "admin"), ("dev", "developer"), ("clerk", "staff")):
        db.make_user(username, role)
    login(client, "owner")
    products = [
        create(client, name=name, code="PRIVATE-REF", supplier="SUPPLIER-REF")
        for name in ("c reference", "a reference", "b reference")
    ]
    assert client.patch("/api/settings", json={"catalog_enabled": True}).status_code == 200
    for username in ("owner", "dev"):
        login(client, username)
        for query in ("PRIVATE-REF", "SUPPLIER-REF"):
            found: list[int] = []
            cursor = None
            while True:
                result = client.get(
                    "/api/products",
                    params={
                        "q": query,
                        "sort": "name",
                        "limit": 1,
                        **({"cursor": cursor} if cursor else {}),
                    },
                ).json()
                found.extend(row["id"] for row in result["items"])
                cursor = result["next_cursor"]
                if cursor is None:
                    break
            assert found == [products[1]["id"], products[2]["id"], products[0]["id"]]
    login(client, "clerk")
    for query in ("PRIVATE-REF", "SUPPLIER-REF"):
        assert (
            client.get("/api/products", params={"q": query, "sort": "name"}).json()["items"] == []
        )
        assert len(workbook_rows(client.get("/api/products/export", params={"q": query}))) == 1
    client.cookies.clear()
    for query in ("PRIVATE-REF", "SUPPLIER-REF"):
        assert client.get("/api/public/products", params={"q": query}).json()["items"] == []
