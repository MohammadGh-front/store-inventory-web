from typing import Annotated

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse

from app import __version__
from app.db.session import check_database

router = APIRouter(prefix="/api")


@router.get("/health")
async def health(database_connected: Annotated[bool, Depends(check_database)]) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_200_OK
        if database_connected
        else status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "status": "ok" if database_connected else "error",
            "version": __version__,
            "database": "connected" if database_connected else "disconnected",
        },
    )
