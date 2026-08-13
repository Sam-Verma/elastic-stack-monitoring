"""Node-level monitoring endpoints."""
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.es_client import es_client
from app.schemas import ApiResponse, NodeInfo, NodeStats, NodeUsage

router = APIRouter(prefix="/nodes", tags=["nodes"])


def _sorted_nodes(data: dict):
    """Return node items from a nodes response, sorted by node name."""
    return sorted(
        data.get("nodes", {}).items(),
        key=lambda kv: (kv[1].get("name") or kv[0]),
    )


def _extract_node_info(nodes_body: dict) -> dict:
    """Pull only the key fields out of a nodes.info response, sorted by name."""
    out = {}
    for node_id, info in _sorted_nodes(nodes_body):
        out[node_id] = {
            "name": info.get("name"),
            "host": info.get("host"),
            "ip": info.get("ip"),
            "transport_address": info.get("transport_address"),
            "roles": info.get("roles", []),
            "version": info.get("version"),
        }
    return out


async def _get_master_node_id() -> Optional[str]:
    """Fetch the elected master node ID from cluster state."""
    try:
        state = await es_client.async_client.cluster.state(metric="master_node")
        return dict(state).get("master_node")
    except Exception:  # noqa: BLE001
        return None


@router.get("/info", response_model=ApiResponse)
async def nodes_info(
    node_id: Optional[str] = Query(
        None, description="Comma-separated node filter (e.g. '_all' or node name)"
    ),
) -> ApiResponse:
    """Return condensed node information (name, host, roles, version) per node.

    Includes the elected ``master_node`` ID so the frontend can highlight
    the currently-elected master among master-eligible nodes.
    """
    try:
        info = await es_client.async_client.nodes.info(
            node_id=node_id or "_all", metric="_all"
        )
        info = dict(info)
        master_node_id = await _get_master_node_id()
        return ApiResponse(
            data={
                "cluster_name": info.get("cluster_name"),
                "master_node": master_node_id,
                "nodes": _extract_node_info(info),
            }
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/stats", response_model=ApiResponse)
async def nodes_stats(
    node_id: Optional[str] = Query(None, description="Comma-separated node filter"),
    metric: Optional[str] = Query(
        None,
        description=(
            "Comma-separated metrics: "
            "_all, jvm, fs, os, process, thread_pool, "
            "transport, http, indices, breaker"
        ),
    ),
) -> ApiResponse:
    """Return node-level statistics (jvm, fs, os, indices ...)."""
    try:
        params: dict = {
            "node_id": node_id or "_all",
            "metric": metric or "_all",
        }
        # index_metric is only valid when metric includes 'indices'
        resolved_metric = metric or "_all"
        if resolved_metric == "indices" or "indices" in resolved_metric.split(","):
            params["index_metric"] = "_all"
        stats = await es_client.async_client.nodes.stats(**params)
        return ApiResponse(data=NodeStats(**dict(stats)).model_dump(by_alias=True))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/usage", response_model=ApiResponse)
async def nodes_usage(
    node_id: Optional[str] = Query(None, description="Comma-separated node filter"),
) -> ApiResponse:
    """Return per-node REST action usage statistics."""
    try:
        usage = await es_client.async_client.nodes.usage(
            node_id=node_id or "_all", metric="_all"
        )
        return ApiResponse(data=NodeUsage(**dict(usage)).model_dump(by_alias=True))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/hot_threads", response_model=ApiResponse)
async def nodes_hot_threads(
    node_id: Optional[str] = Query(None, description="Comma-separated node filter"),
    threads: int = Query(3, ge=1, le=20),
    interval: str = Query("500ms"),
    snapshots: int = Query(10, ge=1, le=50),
    type: Optional[str] = Query(
        None, description="cpu, wait, block or gpu (default: cpu)"
    ),
) -> ApiResponse:
    """Return hot threads information for the given nodes."""
    try:
        params: dict = {
            "threads": threads,
            "interval": interval,
            "snapshots": snapshots,
        }
        if type:
            params["type"] = type

        result = await es_client.async_client.nodes.hot_threads(
            node_id=node_id or "_all", **params
        )
        # hot_threads returns a TextApiResponse (plain text); coerce to str
        # so FastAPI can JSON-serialize the envelope.
        return ApiResponse(data={"hot_threads": str(result)})
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/ids", response_model=ApiResponse)
async def nodes_ids() -> ApiResponse:
    """Return a list of all node IDs (and names) in the cluster."""
    try:
        info = await es_client.async_client.nodes.info(node_id="_all")
        nodes_dict = dict(info).get("nodes", {})
        node_list = [
            {"id": nid, "name": ndata.get("name", "")}
            for nid, ndata in nodes_dict.items()
        ]
        return ApiResponse(data={"count": len(node_list), "nodes": node_list})
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{node_id}/info", response_model=ApiResponse)
async def node_info_by_id(node_id: str) -> ApiResponse:
    """Return info for a single node by id/name."""
    try:
        info = await es_client.async_client.nodes.info(
            node_id=node_id, metric="_all"
        )
        return ApiResponse(data=NodeInfo(**dict(info)).model_dump(by_alias=True))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{node_id}/stats", response_model=ApiResponse)
async def node_stats_by_id(node_id: str) -> ApiResponse:
    """Return stats for a single node by id/name."""
    try:
        stats = await es_client.async_client.nodes.stats(
            node_id=node_id, metric="_all"
        )
        return ApiResponse(data=NodeStats(**dict(stats)).model_dump(by_alias=True))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc
