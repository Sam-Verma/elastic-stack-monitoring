"""Task management endpoints (cluster tasks list, cancel)."""
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.es_client import es_client
from app.schemas import ApiResponse

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.get("/", response_model=ApiResponse)
async def list_tasks(
    actions: Optional[str] = Query(
        None, description="Comma-separated action filter (e.g. 'indices:data/write/*')"
    ),
    nodes: Optional[str] = Query(
        None, description="Comma-separated node filter for tasks"
    ),
    parent_task_id: Optional[str] = Query(
        None, description="Return child tasks of the given parent task id"
    ),
    wait_for_completion: bool = Query(
        False, description="Wait for task completion before returning"
    ),
    detailed: bool = Query(
        True, description="Include detailed task information"
    ),
) -> ApiResponse:
    """Return currently running tasks across the cluster."""
    try:
        params: dict = {
            "detailed": detailed,
            "wait_for_completion": wait_for_completion,
        }
        if actions:
            params["actions"] = actions
        if nodes:
            params["nodes"] = nodes
        if parent_task_id:
            params["parent_task_id"] = parent_task_id

        result = await es_client.async_client.tasks.list(**params)
        return ApiResponse(data=dict(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/{task_id}", response_model=ApiResponse)
async def get_task(
    task_id: str,
    wait_for_completion: bool = Query(
        False, description="Wait for task completion before returning"
    ),
) -> ApiResponse:
    """Return information about a single task by its id (e.g. 'node_id:123')."""
    try:
        result = await es_client.async_client.tasks.get(
            task_id=task_id, wait_for_completion=wait_for_completion
        )
        return ApiResponse(data=dict(result))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/{task_id}/cancel", response_model=ApiResponse)
async def cancel_task(
    task_id: str,
    wait_for_completion: bool = Query(
        False, description="Wait for cancellation to complete"
    ),
) -> ApiResponse:
    """Cancel a running task by its id."""
    try:
        result = await es_client.async_client.tasks.cancel(
            task_id=task_id, wait_for_completion=wait_for_completion
        )
        return ApiResponse(
            success=True, message=f"Task {task_id} cancelled", data=dict(result)
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc