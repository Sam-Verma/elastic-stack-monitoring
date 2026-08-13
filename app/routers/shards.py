"""Shard-level monitoring endpoints (cat shards, allocation, recovery)."""
from typing import Any, List, Optional

from fastapi import APIRouter, HTTPException, Query

from app.es_client import es_client
from app.schemas import ApiResponse

router = APIRouter(prefix="/shards", tags=["shards"])


def _to_list(result: Any) -> List[Any]:
    """Convert an ObjectApiResponse (cat API) to a plain list."""
    if isinstance(result, list):
        return result
    try:
        return list(result)
    except TypeError:
        return [result]


@router.get("/", response_model=ApiResponse)
async def cat_shards(
    index: Optional[str] = Query(None, description="Comma-separated index filter"),
    bytes: str = Query("b", description="One of b, k, m, g, t, p"),
) -> ApiResponse:
    """Return the _cat/shards view of all shards."""
    try:
        result = await es_client.async_client.cat.shards(
            index=index or "*",
            bytes=bytes,
            format="json",
            h="*",
        )
        return ApiResponse(data=_to_list(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/allocation", response_model=ApiResponse)
async def cat_allocation(
    node_id: Optional[str] = Query(None, description="Comma-separated node filter"),
    bytes: str = Query("b", description="One of b, k, m, g, t, p"),
) -> ApiResponse:
    """Return the _cat/allocation view of disk allocation per node."""
    try:
        result = await es_client.async_client.cat.allocation(
            node_id=node_id or "*",
            bytes=bytes,
            format="json",
            h="*",
        )
        return ApiResponse(data=_to_list(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/recovery", response_model=ApiResponse)
async def cat_recovery(
    index: Optional[str] = Query(None, description="Comma-separated index filter"),
    active_only: bool = Query(False, description="Only show active recoveries"),
    detailed: bool = Query(True, description="Detailed recovery info"),
) -> ApiResponse:
    """Return the _cat/recovery view of shard recoveries."""
    try:
        result = await es_client.async_client.cat.recovery(
            index=index or "*",
            active_only=active_only,
            detailed=detailed,
            format="json",
            h="*",
        )
        return ApiResponse(data=_to_list(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/segments", response_model=ApiResponse)
async def cat_segments(
    index: Optional[str] = Query(None, description="Comma-separated index filter"),
    bytes: str = Query("b", description="One of b, k, m, g, t, p"),
) -> ApiResponse:
    """Return the _cat/segments view of low-level Lucene segments."""
    try:
        result = await es_client.async_client.cat.segments(
            index=index or "*",
            bytes=bytes,
            format="json",
            h="*",
        )
        return ApiResponse(data=_to_list(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/unassigned", response_model=ApiResponse)
async def unassigned_shards() -> ApiResponse:
    """Return only the unassigned shards (filtered from _cat/shards)."""
    try:
        result = await es_client.async_client.cat.shards(
            index="*",
            format="json",
            h="*",
        )
        rows = _to_list(result)
        unassigned = [
            row
            for row in rows
            if str(row.get("state", "")).lower() == "unassigned"
        ]
        return ApiResponse(data=unassigned)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc