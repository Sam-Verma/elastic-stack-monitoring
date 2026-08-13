"""JVM-specific monitoring endpoints derived from nodes.stats."""
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.es_client import es_client
from app.metrics_store import metrics_store
from app.schemas import ApiResponse

router = APIRouter(prefix="/jvm", tags=["jvm"])


def _sorted_nodes(stats: dict):
    """Return node items from a nodes.stats response, sorted by node name."""
    return sorted(
        stats.get("nodes", {}).items(),
        key=lambda kv: (kv[1].get("name") or kv[0]),
    )


def _extract_jvm(nodes_body: dict) -> dict:
    """Pull only the JVM section out of a nodes.stats response, sorted by node name."""
    out = {}
    for node_id, info in _sorted_nodes(nodes_body):
        out[node_id] = {
            "name": info.get("name"),
            "host": info.get("host"),
            "jvm": info.get("jvm", {}),
        }
    return out


@router.get("/", response_model=ApiResponse)
async def jvm_overview(
    node_id: Optional[str] = Query(None, description="Comma-separated node filter"),
) -> ApiResponse:
    """Return JVM stats (memory, gc, threads, buffer_pools) per node."""
    try:
        stats = await es_client.async_client.nodes.stats(
            node_id=node_id or "_all", metric="jvm"
        )
        stats = dict(stats)
        return ApiResponse(
            data={
                "cluster_name": stats.get("cluster_name"),
                "nodes": _extract_jvm(stats),
            }
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/memory", response_model=ApiResponse)
async def jvm_memory(
    node_id: Optional[str] = Query(None, description="Comma-separated node filter"),
) -> ApiResponse:
    """Return JVM heap & non-heap memory usage per node."""
    try:
        stats = await es_client.async_client.nodes.stats(
            node_id=node_id or "_all", metric="jvm"
        )
        stats = dict(stats)
        out = {}
        for nid, info in _sorted_nodes(stats):
            jvm = info.get("jvm", {})
            mem = jvm.get("mem", {})
            out[nid] = {
                "name": info.get("name"),
                "heap_used_in_bytes": mem.get("heap_used_in_bytes"),
                "heap_used_percent": mem.get("heap_used_percent"),
                "heap_max_in_bytes": mem.get("heap_max_in_bytes"),
                "non_heap_used_in_bytes": mem.get("non_heap_used_in_bytes"),
                "pools": mem.get("pools", {}),
            }
        return ApiResponse(data=out)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Historical trend endpoint (Kibana-style min/avg/max over time)
# ---------------------------------------------------------------------------
_RANGE_SECONDS = {
    "1h": 3600,
    "6h": 21600,
    "24h": 86400,
    "7d": 604800,
    "30d": 2592000,
    "all": None,
}


@router.get("/memory/trend", response_model=ApiResponse)
async def jvm_memory_trend(
    node_id: Optional[str] = Query(None, description="Filter to a single node id"),
    interval: str = Query(
        "hour",
        description="Bucket size: minute, hour, or day",
        pattern="^(minute|hour|day)$",
    ),
    range: str = Query(
        "24h",
        description="Time range: 1h, 6h, 24h, 7d, 30d, or all",
        pattern="^(1h|6h|24h|7d|30d|all)$",
    ),
) -> ApiResponse:
    """Return aggregated JVM heap-memory trend over time.

    Results are grouped by the requested ``interval`` (minute/hour/day)
    and each bucket contains ``min``, ``avg`` and ``max`` values —
    similar to Kibana Stack Monitoring.
    """
    now = datetime.now(timezone.utc)
    seconds = _RANGE_SECONDS.get(range, 86400)
    since = (now - timedelta(seconds=seconds)).timestamp() if seconds else None

    buckets = metrics_store.query_jvm_trend(
        node_id=node_id,
        interval=interval,
        since=since,
        until=now.timestamp(),
    )

    # Per-node breakdown (useful for multi-node clusters)
    per_node = metrics_store.query_jvm_trend_per_node(
        interval=interval,
        since=since,
        until=now.timestamp(),
    )

    nodes = metrics_store.list_nodes()

    return ApiResponse(
        data={
            "range": range,
            "interval": interval,
            "node_id": node_id,
            "buckets": buckets,
            "per_node": per_node,
            "nodes": nodes,
            "latest_snapshot": metrics_store.latest_snapshot_time(),
        }
    )


@router.get("/gc", response_model=ApiResponse)
async def jvm_gc(
    node_id: Optional[str] = Query(None, description="Comma-separated node filter"),
) -> ApiResponse:
    """Return JVM garbage collectors stats per node."""
    try:
        stats = await es_client.async_client.nodes.stats(
            node_id=node_id or "_all", metric="jvm"
        )
        stats = dict(stats)
        out = {}
        for nid, info in _sorted_nodes(stats):
            out[nid] = {
                "name": info.get("name"),
                "gc": info.get("jvm", {}).get("gc", {}),
            }
        return ApiResponse(data=out)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/threads", response_model=ApiResponse)
async def jvm_threads(
    node_id: Optional[str] = Query(None, description="Comma-separated node filter"),
) -> ApiResponse:
    """Return JVM thread counts per node."""
    try:
        stats = await es_client.async_client.nodes.stats(
            node_id=node_id or "_all", metric="jvm"
        )
        stats = dict(stats)
        out = {}
        for nid, info in _sorted_nodes(stats):
            out[nid] = {
                "name": info.get("name"),
                "threads": info.get("jvm", {}).get("threads", {}),
            }
        return ApiResponse(data=out)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/buffer_pools", response_model=ApiResponse)
async def jvm_buffer_pools(
    node_id: Optional[str] = Query(None, description="Comma-separated node filter"),
) -> ApiResponse:
    """Return JVM direct/mapped buffer pool stats per node."""
    try:
        stats = await es_client.async_client.nodes.stats(
            node_id=node_id or "_all", metric="jvm"
        )
        stats = dict(stats)
        out = {}
        for nid, info in _sorted_nodes(stats):
            out[nid] = {
                "name": info.get("name"),
                "buffer_pools": info.get("jvm", {}).get("buffer_pools", {}),
            }
        return ApiResponse(data=out)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc