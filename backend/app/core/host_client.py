"""Client for the allowlisted host helper. No Docker socket or shell access."""

from typing import Any

import httpx

from app.api.deps import api_error
from app.core.config import Settings


async def call(
    settings: Settings, method: str, path: str, payload: dict[str, Any] | None = None
) -> dict[str, Any]:
    if not settings.developer_socket:
        raise api_error(503, "host_helper_unavailable")
    try:
        transport = httpx.AsyncHTTPTransport(uds=settings.developer_socket)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://host", timeout=60
        ) as client:
            response = await client.request(method, path, json=payload)
        result: dict[str, Any] = response.json()
        if response.status_code >= 400:
            # Only codes from the helper protocol are returned, never raw subprocess output.
            raise api_error(response.status_code, "host_operation_rejected")
        return result
    except (httpx.HTTPError, ValueError, OSError):
        raise api_error(503, "host_helper_unavailable") from None
