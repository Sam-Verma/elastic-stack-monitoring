"""Snapshot, repository and template management endpoints.

Route ordering matters: literal-prefixed paths (``/repositories/*``,
``/templates/*``, ``/status``) are registered *before* the parameterised
``/{repository}/{snapshot}`` routes so they are not shadowed.
"""
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.es_client import es_client
from app.schemas import (
    ApiResponse,
    CloneSnapshotRequest,
    CreateRepositoryRequest,
    CreateSnapshotRequest,
    RestoreSnapshotRequest,
)

router = APIRouter(prefix="/snapshots", tags=["snapshots & templates"])


# ---------------------------------------------------------------------------
# Snapshots — list (root path)
# ---------------------------------------------------------------------------
@router.get("/", response_model=ApiResponse)
async def list_snapshots(
    repository: str = Query("_all", description="Repository name"),
    ignore_unavailable: bool = Query(
        False, description="Ignore unavailable snapshots"
    ),
) -> ApiResponse:
    """Return snapshots for the given repository (``_all`` by default).

    ES 7.x ``snapshot.get()`` does not include size fields, so we also
    call ``snapshot.status()`` per-repository and merge
    ``stats.total.size_in_bytes`` / ``file_count`` into each snapshot
    as ``total_size_in_bytes`` / ``total_file_count``.
    """
    try:
        result = await es_client.async_client.snapshot.get(
            repository=repository,
            snapshot="*",
            ignore_unavailable=ignore_unavailable,
        )
        data = dict(result)
        snapshots = data.get("snapshots", [])

        # --- Merge size data from snapshot.status() ---
        # Determine which repositories we need to query
        if repository == "_all":
            repos_to_query = sorted({
                s.get("repository") for s in snapshots if s.get("repository")
            })
        else:
            repos_to_query = [repository]

        # Build a lookup: (repo, snapshot_name) -> {size_in_bytes, file_count}
        size_lookup: dict[tuple[str, str], dict] = {}
        for repo in repos_to_query:
            try:
                status_result = await es_client.async_client.snapshot.status(
                    repository=repo,
                )
                status_data = dict(status_result)
                # status returns {snapshots: {repo: {snapshots: [...]}}}
                repo_block = status_data.get("snapshots", {}).get(repo, {})
                for st_snap in repo_block.get("snapshots", []):
                    name = st_snap.get("snapshot")
                    if not name:
                        continue
                    stats = st_snap.get("stats", {})
                    total = stats.get("total", {})
                    size_lookup[(repo, name)] = {
                        "total_size_in_bytes": total.get("size_in_bytes", 0),
                        "total_file_count": total.get("file_count", 0),
                    }
            except Exception:  # noqa: BLE001
                # Status call may fail for some repos; skip gracefully
                pass

        # Merge size data into each snapshot
        for snap in snapshots:
            repo = snap.get("repository", "")
            name = snap.get("snapshot", "")
            key = (repo, name)
            if key in size_lookup:
                snap["total_size_in_bytes"] = size_lookup[key]["total_size_in_bytes"]
                snap["total_file_count"] = size_lookup[key]["total_file_count"]

        return ApiResponse(data=data)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Repositories  (literal prefix — must precede ``/{repository}/{snapshot}``)
# ---------------------------------------------------------------------------
@router.get("/repositories", response_model=ApiResponse)
async def list_repositories() -> ApiResponse:
    """Return all registered snapshot repositories."""
    try:
        result = await es_client.async_client.snapshot.get_repository(name="*")
        return ApiResponse(data=dict(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/repositories/{repository}", response_model=ApiResponse)
async def create_repository(
    repository: str, body: CreateRepositoryRequest
) -> ApiResponse:
    """Create or update a snapshot repository."""
    try:
        result = await es_client.async_client.snapshot.create_repository(
            name=repository,
            body={"type": body.type, "settings": body.settings},
            verify=body.verify,
        )
        return ApiResponse(
            success=True,
            message=f"Repository '{repository}' created",
            data=dict(result),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/repositories/{repository}", response_model=ApiResponse)
async def get_repository(repository: str) -> ApiResponse:
    """Return information about a single snapshot repository."""
    try:
        result = await es_client.async_client.snapshot.get_repository(
            name=repository
        )
        return ApiResponse(data=dict(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.delete("/repositories/{repository}", response_model=ApiResponse)
async def delete_repository(repository: str) -> ApiResponse:
    """Delete a snapshot repository."""
    try:
        result = await es_client.async_client.snapshot.delete_repository(
            name=repository
        )
        return ApiResponse(
            success=True,
            message=f"Repository '{repository}' deleted",
            data=dict(result),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/repositories/{repository}/verify", response_model=ApiResponse)
async def verify_repository(repository: str) -> ApiResponse:
    """Verify connectivity to a snapshot repository."""
    try:
        result = await es_client.async_client.snapshot.verify_repository(
            repository=repository
        )
        return ApiResponse(
            success=True,
            message=f"Repository {repository} verified",
            data=dict(result),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/repositories/{repository}/cleanup", response_model=ApiResponse)
async def cleanup_repository(repository: str) -> ApiResponse:
    """Remove stale data from a snapshot repository."""
    try:
        result = await es_client.async_client.snapshot.cleanup_repository(
            name=repository
        )
        return ApiResponse(
            success=True,
            message=f"Repository '{repository}' cleaned up",
            data=dict(result),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Templates  (literal prefix — must precede ``/{repository}/{snapshot}``)
# ---------------------------------------------------------------------------
@router.get("/templates/index", response_model=ApiResponse)
async def index_templates(
    name: str = Query("*", description="Template name pattern"),
) -> ApiResponse:
    """Return index templates (new composable templates)."""
    try:
        result = await es_client.async_client.indices.get_index_template(
            name=name
        )
        return ApiResponse(data=dict(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/templates/component", response_model=ApiResponse)
async def component_templates(
    name: str = Query("*", description="Template name pattern"),
) -> ApiResponse:
    """Return component templates."""
    try:
        result = await es_client.async_client.cluster.get_component_template(
            name=name
        )
        return ApiResponse(data=dict(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/templates/legacy", response_model=ApiResponse)
async def legacy_templates(
    name: str = Query("*", description="Template name pattern"),
) -> ApiResponse:
    """Return legacy (v1) index templates."""
    try:
        result = await es_client.async_client.indices.get_template(name=name)
        return ApiResponse(data=dict(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Status  (single-segment literal — no conflict with 2-seg parameterised)
# ---------------------------------------------------------------------------
@router.get("/status", response_model=ApiResponse)
async def snapshot_status(
    repository: Optional[str] = Query(None, description="Repository filter"),
    snapshot: Optional[str] = Query(None, description="Snapshot filter"),
) -> ApiResponse:
    """Return detailed status of snapshots currently executing."""
    try:
        params: dict = {}
        if repository:
            params["repository"] = repository
        if snapshot:
            params["snapshot"] = snapshot
        result = await es_client.async_client.snapshot.status(**params)
        return ApiResponse(data=dict(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


# ---------------------------------------------------------------------------
# Snapshots — parameterised routes (must be LAST)
# ---------------------------------------------------------------------------
@router.post("/{repository}/{snapshot}", response_model=ApiResponse)
async def create_snapshot(
    repository: str,
    snapshot: str,
    body: CreateSnapshotRequest,
    ignore_unavailable: bool = Query(
        False, description="Ignore unavailable snapshots"
    ),
) -> ApiResponse:
    """Create a snapshot in the given repository."""
    try:
        result = await es_client.async_client.snapshot.create(
            repository=repository,
            snapshot=snapshot,
            indices=body.indices,
            ignore_unavailable=body.ignore_unavailable,
            include_global_state=body.include_global_state,
            partial=body.partial,
            wait_for_completion=body.wait_for_completion,
            metadata=body.metadata,
        )
        return ApiResponse(
            success=True,
            message=f"Snapshot '{snapshot}' initiated in '{repository}'",
            data=dict(result),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{repository}/{snapshot}", response_model=ApiResponse)
async def get_snapshot(
    repository: str,
    snapshot: str,
    ignore_unavailable: bool = Query(False),
) -> ApiResponse:
    """Return information about a single snapshot.

    Also merges size data from ``snapshot.status()`` since ES 7.x's
    ``snapshot.get()`` does not include ``total_size_in_bytes``.
    """
    try:
        result = await es_client.async_client.snapshot.get(
            repository=repository,
            snapshot=snapshot,
            ignore_unavailable=ignore_unavailable,
        )
        data = dict(result)
        # Merge size data from snapshot.status()
        try:
            status_result = await es_client.async_client.snapshot.status(
                repository=repository,
                snapshot=snapshot,
            )
            status_data = dict(status_result)
            repo_block = status_data.get("snapshots", {}).get(repository, {})
            for st_snap in repo_block.get("snapshots", []):
                if st_snap.get("snapshot") == snapshot:
                    stats = st_snap.get("stats", {})
                    total = stats.get("total", {})
                    processed = stats.get("processed", {})
                    for snap in data.get("snapshots", []):
                        snap["total_size_in_bytes"] = total.get("size_in_bytes", 0)
                        snap["total_file_count"] = total.get("file_count", 0)
                        snap["processed_size_in_bytes"] = processed.get("size_in_bytes", 0)
                        snap["processed_file_count"] = processed.get("file_count", 0)
                    break
        except Exception:  # noqa: BLE001
            pass
        return ApiResponse(data=data)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.delete("/{repository}/{snapshot}", response_model=ApiResponse)
async def delete_snapshot(repository: str, snapshot: str) -> ApiResponse:
    """Delete one or more snapshots."""
    try:
        result = await es_client.async_client.snapshot.delete(
            repository=repository,
            snapshot=snapshot,
        )
        return ApiResponse(
            success=True,
            message=f"Snapshot '{snapshot}' deleted from '{repository}'",
            data=dict(result),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/{repository}/{snapshot}/restore", response_model=ApiResponse)
async def restore_snapshot(
    repository: str,
    snapshot: str,
    body: RestoreSnapshotRequest,
) -> ApiResponse:
    """Restore indices from a snapshot."""
    try:
        result = await es_client.async_client.snapshot.restore(
            repository=repository,
            snapshot=snapshot,
            indices=body.indices,
            ignore_unavailable=body.ignore_unavailable,
            include_global_state=body.include_global_state,
            include_aliases=body.include_aliases,
            partial=body.partial,
            rename_pattern=body.rename_pattern,
            rename_replacement=body.rename_replacement,
            index_settings=body.index_settings,
            ignore_index_settings=body.ignore_index_settings,
            wait_for_completion=body.wait_for_completion,
        )
        return ApiResponse(
            success=True,
            message=f"Restore of '{snapshot}' initiated",
            data=dict(result),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/{repository}/{snapshot}/clone", response_model=ApiResponse)
async def clone_snapshot(
    repository: str,
    snapshot: str,
    body: CloneSnapshotRequest,
) -> ApiResponse:
    """Clone indices from one snapshot into a new snapshot."""
    try:
        result = await es_client.async_client.snapshot.clone(
            repository=repository,
            snapshot=snapshot,
            target_snapshot=body.target_snapshot,
            indices=body.indices,
        )
        return ApiResponse(
            success=True,
            message=f"Snapshot '{snapshot}' cloned to '{body.target_snapshot}'",
            data=dict(result),
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc