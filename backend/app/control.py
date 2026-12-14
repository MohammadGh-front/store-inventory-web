"""Independent management API: remains available while the inventory API restarts.

No inventory scheduler or API-presence lock runs in this service. Restore/deploy
jobs are owned by the separately installed host helper and journaled outside DB.
"""

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError

from app.api.auth import router as auth_router
from app.api.backups import router as backups_router
from app.api.developer import router as developer_router
from app.api.health import router as health_router
from app.core.developer_access import control_writes, guard
from app.main import csrf_guard, safe_validation_error

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.middleware("http")(csrf_guard)
app.middleware("http")(control_writes)
app.middleware("http")(guard)
app.add_exception_handler(RequestValidationError, safe_validation_error)
app.include_router(developer_router)
app.include_router(backups_router)
app.include_router(health_router)
app.include_router(auth_router)
