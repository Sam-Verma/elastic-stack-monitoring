"""Compact-and-tabular (_cat) API endpoints.

These mirror the Elasticsearch ``_cat/*`` family — lightweight, tabular
views ideal for dashboards and quick cluster inspection.  Every endpoint
returns a JSON array of rows (one object per row) with *all* columns
(``h=*``) so the UI can pick the most relevant fields to render.
"""
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query

from app.es_client import es_client
from app.schemas import ApiResponse

router = APIRouter(prefix="/cat", tags=["cat"])


def _to_list(result: Any) -> List[Any]:
    """Convert an ObjectApiResponse (cat API) to a plain list."""
    if isinstance(result, list):
        return result
    try:
        return list(result)
    except TypeError:
        return [result]


async def _cat(call: Any, **params: Any) -> List[Any]:
    """Invoke a ``cat.*`` coroutine with JSON output and all columns."""
    result = await call(format="json", h="*", **params)
    return _to_list(result)


def _err(exc: Exception) -> HTTPException:
    """Wrap an Elasticsearch error in a consistent 502 HTTPException."""
    return HTTPException(status_code=502, detail=str(exc))


@router.get("/health", response_model=ApiResponse)
async def cat_health() -> ApiResponse:
    """``_cat/health`` — compact cluster health timeline (one row per tick)."""
    try:
        return ApiResponse(data=await _cat(es_client.async_client.cat.health))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/nodes", response_model=ApiResponse)
async def cat_nodes(
    bytes: str = Query("b", description="Byte unit for size columns: b, k, m, g, t, p"),
) -> ApiResponse:
    """``_cat/nodes`` — compact node overview (heap, ram, cpu, disk, role)."""
    try:
        return ApiResponse(
            data=await _cat(es_client.async_client.cat.nodes, bytes=bytes)
        )
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/aliases", response_model=ApiResponse)
async def cat_aliases(
    name: Optional[str] = Query(None, description="Comma-separated alias filter"),
) -> ApiResponse:
    """``_cat/aliases`` — alias → index mapping inventory."""
    try:
        params: Dict[str, Any] = {}
        if name:
            params["name"] = name
        return ApiResponse(
            data=await _cat(es_client.async_client.cat.aliases, **params)
        )
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/thread_pool", response_model=ApiResponse)
async def cat_thread_pool() -> ApiResponse:
    """``_cat/thread_pool`` — thread-pool activity per node (active/queue/rejected)."""
    try:
        return ApiResponse(data=await _cat(es_client.async_client.cat.thread_pool))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/plugins", response_model=ApiResponse)
async def cat_plugins() -> ApiResponse:
    """``_cat/plugins`` — installed plugins per node."""
    try:
        return ApiResponse(data=await _cat(es_client.async_client.cat.plugins))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/pending_tasks", response_model=ApiResponse)
async def cat_pending_tasks() -> ApiResponse:
    """``_cat/pending_tasks`` — pending cluster-state update tasks."""
    try:
        return ApiResponse(data=await _cat(es_client.async_client.cat.pending_tasks))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/master", response_model=ApiResponse)
async def cat_master() -> ApiResponse:
    """``_cat/master`` — identity of the elected master node."""
    try:
        return ApiResponse(data=await _cat(es_client.async_client.cat.master))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/nodeattrs", response_model=ApiResponse)
async def cat_nodeattrs() -> ApiResponse:
    """``_cat/nodeattrs`` — custom node attributes (rack/zone awareness)."""
    try:
        return ApiResponse(data=await _cat(es_client.async_client.cat.nodeattrs))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/repositories", response_model=ApiResponse)
async def cat_repositories() -> ApiResponse:
    """``_cat/repositories`` — registered snapshot repositories."""
    try:
        return ApiResponse(data=await _cat(es_client.async_client.cat.repositories))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/snapshots", response_model=ApiResponse)
async def cat_snapshots(
    repository: Optional[str] = Query(
        None, description="Limit to a single repository (default: all)"
    ),
) -> ApiResponse:
    """``_cat/snapshots`` — compact snapshot listing across repositories."""
    try:
        params: Dict[str, Any] = {}
        if repository:
            params["repository"] = repository
        return ApiResponse(
            data=await _cat(es_client.async_client.cat.snapshots, **params)
        )
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/tasks", response_model=ApiResponse)
async def cat_tasks(
    detailed: bool = Query(False, description="Include detailed task info"),
) -> ApiResponse:
    """``_cat/tasks`` — currently running tasks (compact view)."""
    try:
        return ApiResponse(
            data=await _cat(es_client.async_client.cat.tasks, detailed=detailed)
        )
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/templates", response_model=ApiResponse)
async def cat_templates() -> ApiResponse:
    """``_cat/templates`` — legacy (v1) index templates."""
    try:
        return ApiResponse(data=await _cat(es_client.async_client.cat.templates))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/fielddata", response_model=ApiResponse)
async def cat_fielddata(
    bytes: str = Query("b", description="Byte unit for size columns: b, k, m, g, t, p"),
) -> ApiResponse:
    """``_cat/fielddata`` — heap used by fielddata per node/field."""
    try:
        return ApiResponse(
            data=await _cat(es_client.async_client.cat.fielddata, bytes=bytes)
        )
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/count", response_model=ApiResponse)
async def cat_count(
    index: Optional[str] = Query(None, description="Comma-separated index filter"),
) -> ApiResponse:
    """``_cat/count`` — total document count (cluster-wide or per index)."""
    try:
        params: Dict[str, Any] = {}
        if index:
            params["index"] = index
        return ApiResponse(data=await _cat(es_client.async_client.cat.count, **params))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/component_templates", response_model=ApiResponse)
async def cat_component_templates() -> ApiResponse:
    """``_cat/component_templates`` — reusable component templates."""
    try:
        return ApiResponse(
            data=await _cat(es_client.async_client.cat.component_templates)
        )
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc


@router.get("/data_streams", response_model=ApiResponse)
async def cat_data_streams() -> ApiResponse:
    """``_cat/data_streams`` — data streams with health & generation."""
    try:
        return ApiResponse(data=await _cat(es_client.async_client.cat.data_streams))
    except Exception as exc:  # noqa: BLE001
        raise _err(exc) from exc