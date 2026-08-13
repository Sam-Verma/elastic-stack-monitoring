"""Cluster-level monitoring endpoints."""
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.es_client import es_client
from app.schemas import (
    ApiResponse,
    ClusterHealth,
    ClusterInfo,
    ClusterSettings,
    ClusterStats,
)

router = APIRouter(prefix="/cluster", tags=["cluster"])


@router.get("/info", response_model=ApiResponse)
async def cluster_info() -> ApiResponse:
    """Return basic cluster information (root endpoint data)."""
    try:
        info = await es_client.async_client.info()
        return ApiResponse(data=ClusterInfo(**dict(info)).model_dump(by_alias=True))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/health", response_model=ApiResponse)
async def cluster_health(
    level: Optional[str] = Query(
        None, description="One of cluster, indices or shards"
    ),
) -> ApiResponse:
    """Return cluster health, optionally at index/shard level."""
    params: dict = {}
    if level:
        if level not in {"cluster", "indices", "shards"}:
            raise HTTPException(
                status_code=400,
                detail="level must be one of: cluster, indices, shards",
            )
        params["level"] = level

    try:
        health = await es_client.async_client.cluster.health(**params)
        return ApiResponse(
            data=ClusterHealth(**dict(health)).model_dump(by_alias=True)
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/stats", response_model=ApiResponse)
async def cluster_stats(
    node_id: Optional[str] = Query(
        None, description="Node filter (e.g. '_all' or specific node id)"
    ),
) -> ApiResponse:
    """Return high-level cluster stats aggregated across nodes & indices."""
    try:
        stats = await es_client.async_client.cluster.stats(
            node_id=node_id or "_all"
        )
        return ApiResponse(
            data=ClusterStats(**dict(stats)).model_dump(by_alias=True)
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/settings", response_model=ApiResponse)
async def cluster_settings(
    flat_settings: bool = Query(
        True, description="Return settings in flat dot-notation form"
    ),
    include_defaults: bool = Query(
        False, description="Include default cluster settings"
    ),
) -> ApiResponse:
    """Return persistent, transient and (optionally) default cluster settings."""
    try:
        settings = await es_client.async_client.cluster.get_settings(
            flat_settings=flat_settings,
            include_defaults=include_defaults,
        )
        return ApiResponse(
            data=ClusterSettings(**dict(settings)).model_dump(by_alias=True)
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/pending_tasks", response_model=ApiResponse)
async def pending_tasks() -> ApiResponse:
    """Return the list of pending cluster-state-update tasks."""
    try:
        tasks = await es_client.async_client.cluster.pending_tasks()
        return ApiResponse(data=dict(tasks))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/state", response_model=ApiResponse)
async def cluster_state(
    metric: str = Query(
        "_all", description="Comma-separated metric filter (e.g. 'metadata,nodes')"
    ),
    index: Optional[str] = Query(None, description="Comma-separated index filter"),
) -> ApiResponse:
    """Return the internal cluster state for the requested metrics/indices."""
    try:
        state = await es_client.async_client.cluster.state(
            metric=metric,
            index=index or "*",
        )
        return ApiResponse(data=dict(state))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/allocation", response_model=ApiResponse)
async def cluster_allocation() -> ApiResponse:
    """Return shard allocation decisions explained by the allocator.

    When unassigned shards exist, returns the allocation explanation for a
    randomly-chosen unassigned shard. When the cluster is fully allocated
    (no unassigned shards), returns an informational response instead of
    raising an error — the underlying ``allocation_explain`` API requires
    either an unassigned shard or an explicit shard target.
    """
    try:
        # allocation_explain with no shard target only succeeds when there
        # are unassigned shards; check the cluster health first.
        health = await es_client.async_client.cluster.health()
        unassigned = int(health.get("unassigned_shards", 0))

        if not unassigned:
            return ApiResponse(
                success=True,
                message=(
                    "No unassigned shards in the cluster; nothing to explain."
                ),
                data={
                    "unassigned_shards": 0,
                    "note": (
                        "Allocation explain requires either an unassigned "
                        "shard or an explicit shard target "
                        "(index, shard, primary)."
                    ),
                },
            )

        allocation = await es_client.async_client.cluster.allocation_explain(
            include_disk_info=True,
            include_yes_decisions=False,
        )
        return ApiResponse(data=dict(allocation))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc
