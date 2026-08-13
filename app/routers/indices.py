"""Index-level monitoring endpoints."""
from typing import Any, List

from fastapi import APIRouter, HTTPException, Query

from app.es_client import es_client
from app.schemas import (
    ApiResponse,
    IndexAliases,
    IndexInfo,
    IndexSettings,
    IndexStats,
)

router = APIRouter(prefix="/indices", tags=["indices"])


def _to_list(result: Any) -> List[Any]:
    """Convert an ObjectApiResponse (cat API) to a plain list."""
    if isinstance(result, list):
        return result
    try:
        return list(result)
    except TypeError:
        return [result]


@router.get("/cat", response_model=ApiResponse)
async def cat_indices(
    bytes: str = Query("b", description="One of b, k, m, g, t, p"),
    expand_wildcards: str = Query("open", description="open, closed, hidden, all"),
) -> ApiResponse:
    """Return the _cat/indices view with health, status, shards and replicas."""
    try:
        result = await es_client.async_client.cat.indices(
            index="*",
            bytes=bytes,
            format="json",
            expand_wildcards=expand_wildcards,
            h="health,status,index,pri,rep,docs.count,docs.deleted,store.size",
        )
        rows = _to_list(result)
        # Normalize field names for the frontend
        cleaned = []
        for row in rows:
            cleaned.append(
                {
                    "index": row.get("index", ""),
                    "health": row.get("health", "unknown") or "unknown",
                    "status": row.get("status", "—") or "—",
                    "primaries": int(row.get("pri", 0) or 0),
                    "replicas": int(row.get("rep", 0) or 0),
                    "docs_count": int(row.get("docs.count", 0) or 0),
                    "docs_deleted": int(row.get("docs.deleted", 0) or 0),
                    "store_size": int(row.get("store.size", 0) or 0),
                }
            )
        return ApiResponse(data=cleaned)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/", response_model=ApiResponse)
async def list_indices(
    expand_wildcards: str = Query("open", description="open, closed, hidden, all"),
) -> ApiResponse:
    """List all indices with their settings, mappings and aliases."""
    try:
        result = await es_client.async_client.indices.get(
            index="*",
            expand_wildcards=expand_wildcards,
        )
        return ApiResponse(
            data=IndexInfo(indices=dict(result)).model_dump(by_alias=True)
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/stats", response_model=ApiResponse)
async def all_index_stats(
    metric: str = Query(
        "_all",
        description=(
            "Comma-separated: _all, docs, store, indexing, get, search, "
            "merges, flush, refresh, query_cache, fielddata, segments, "
            "translog, completion"
        ),
    ),
) -> ApiResponse:
    """Return statistics for all indices in the cluster."""
    try:
        stats = await es_client.async_client.indices.stats(metric=metric)
        return ApiResponse(
            data=IndexStats.model_validate(dict(stats)).model_dump(by_alias=True)
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{index}", response_model=ApiResponse)
async def get_index(index: str) -> ApiResponse:
    """Return information for a single index."""
    try:
        result = await es_client.async_client.indices.get(index=index)
        return ApiResponse(
            data=IndexInfo(indices=dict(result)).model_dump(by_alias=True)
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{index}/stats", response_model=ApiResponse)
async def index_stats(
    index: str,
    metric: str = Query(
        "_all",
        description=(
            "Comma-separated: _all, docs, store, indexing, get, search, "
            "merges, flush, refresh, query_cache, fielddata, segments, "
            "translog, completion"
        ),
    ),
) -> ApiResponse:
    """Return statistics for the given index."""
    try:
        stats = await es_client.async_client.indices.stats(
            index=index, metric=metric
        )
        return ApiResponse(
            data=IndexStats.model_validate(dict(stats)).model_dump(by_alias=True)
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{index}/aliases", response_model=ApiResponse)
async def index_aliases(index: str) -> ApiResponse:
    """Return aliases for the given index."""
    try:
        aliases = await es_client.async_client.indices.get_alias(index=index)
        return ApiResponse(
            data=IndexAliases(aliases=dict(aliases)).model_dump(by_alias=True)
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{index}/mappings", response_model=ApiResponse)
async def index_mappings(index: str) -> ApiResponse:
    """Return mappings for the given index."""
    try:
        result = await es_client.async_client.indices.get_mapping(index=index)
        mappings = {}
        for idx_name, body in dict(result).items():
            mappings[idx_name] = body.get("mappings", {})
        return ApiResponse(data=mappings)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{index}/settings", response_model=ApiResponse)
async def index_settings(
    index: str,
    flat_settings: bool = Query(False, description="Use flat dot notation"),
) -> ApiResponse:
    """Return settings for the given index."""
    try:
        result = await es_client.async_client.indices.get_settings(
            index=index, flat_settings=flat_settings
        )
        settings = {}
        for idx_name, body in dict(result).items():
            settings[idx_name] = body.get("settings", body)
        return ApiResponse(data=settings)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{index}/recovery", response_model=ApiResponse)
async def index_recovery(
    index: str,
    detailed: bool = Query(False, description="Include detailed recovery info"),
    active_only: bool = Query(False, description="Only active recoveries"),
) -> ApiResponse:
    """Return shard recovery information for the given index."""
    try:
        recovery = await es_client.async_client.indices.recovery(
            index=index, detailed=detailed, active_only=active_only
        )
        return ApiResponse(data=dict(recovery))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{index}/segments", response_model=ApiResponse)
async def index_segments(
    index: str,
    detailed: bool = Query(False, description="Include detailed segment info"),
) -> ApiResponse:
    """Return Lucene segments information for the given index."""
    try:
        segments = await es_client.async_client.indices.segments(
            index=index, verbose=detailed
        )
        return ApiResponse(data=dict(segments))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{index}/shard_stores", response_model=ApiResponse)
async def index_shard_stores(index: str) -> ApiResponse:
    """Return shard store information for the given index."""
    try:
        stores = await es_client.async_client.indices.shard_stores(index=index)
        return ApiResponse(data=dict(stores))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{index}/count", response_model=ApiResponse)
async def index_count(index: str) -> ApiResponse:
    """Return document count for the given index."""
    try:
        count = await es_client.async_client.count(index=index)
        return ApiResponse(data=dict(count))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc