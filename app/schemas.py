"""Pydantic models that shape the API responses."""
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, ConfigDict


# ---------------------------------------------------------------------------
# Generic wrappers
# ---------------------------------------------------------------------------
class ApiResponse(BaseModel):
    """Standard envelope returned by every endpoint."""

    success: bool = True
    message: str = "ok"
    data: Optional[Any] = None


class ErrorResponse(BaseModel):
    success: bool = False
    message: str
    detail: Optional[Any] = None


# ---------------------------------------------------------------------------
# Cluster
# ---------------------------------------------------------------------------
class ClusterHealth(BaseModel):
    cluster_name: str
    status: str
    timed_out: bool
    number_of_nodes: int
    number_of_data_nodes: int
    active_primary_shards: int
    active_shards: int
    relocating_shards: int
    initializing_shards: int
    unassigned_shards: int
    delayed_unassigned_shards: int
    number_of_pending_tasks: int
    number_of_in_flight_fetch: int
    task_max_waiting_in_queue_millis: int
    active_shards_percent_as_number: float


class ClusterStats(BaseModel):
    cluster_name: str
    cluster_uuid: str
    version: Optional[Dict[str, Any]] = None
    health: Optional[Dict[str, Any]] = None
    nodes: Dict[str, Any]
    indices: Dict[str, Any]


class ClusterInfo(BaseModel):
    name: str
    cluster_name: str
    cluster_uuid: str
    version: Dict[str, Any]
    tagline: str


class ClusterSettings(BaseModel):
    persistent: Dict[str, Any]
    transient: Dict[str, Any]
    defaults: Dict[str, Any] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Nodes
# ---------------------------------------------------------------------------
class NodeInfo(BaseModel):
    nodes: Dict[str, Any]


class NodeStats(BaseModel):
    cluster_name: str
    nodes: Dict[str, Any]


class NodeUsage(BaseModel):
    cluster_name: str
    nodes: Dict[str, Any]


# ---------------------------------------------------------------------------
# Indices
# ---------------------------------------------------------------------------
class IndexInfo(BaseModel):
    indices: Dict[str, Any]


class IndexStats(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    all: Dict[str, Any] = Field(default_factory=dict, alias="_all")
    shards: Dict[str, Any] = Field(default_factory=dict, alias="_shards")
    indices: Dict[str, Any] = Field(default_factory=dict)


class IndexAliases(BaseModel):
    aliases: Dict[str, Any]


class IndexMappings(BaseModel):
    mappings: Dict[str, Any]


class IndexSettings(BaseModel):
    settings: Dict[str, Any]


# ---------------------------------------------------------------------------
# Shards / Recovery
# ---------------------------------------------------------------------------
class ShardInfo(BaseModel):
    shards: List[Dict[str, Any]]


class RecoveryInfo(BaseModel):
    recovery: Dict[str, Any]


# ---------------------------------------------------------------------------
# JVM / Thread pool / Tasks
# ---------------------------------------------------------------------------
class PendingTasks(BaseModel):
    tasks: List[Dict[str, Any]]


class TaskList(BaseModel):
    nodes: Dict[str, Any] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Snapshots / Repositories / Templates
# ---------------------------------------------------------------------------
class SnapshotInfo(BaseModel):
    snapshots: List[Dict[str, Any]]


class RepositoryInfo(BaseModel):
    repositories: List[Dict[str, Any]]


class TemplateInfo(BaseModel):
    templates: Dict[str, Any] = Field(default_factory=dict)


class IndexTemplateInfo(BaseModel):
    index_templates: List[Dict[str, Any]] = Field(default_factory=list)


class ComponentTemplateInfo(BaseModel):
    component_templates: List[Dict[str, Any]] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Snapshot management request bodies (write operations)
# ---------------------------------------------------------------------------
class CreateRepositoryRequest(BaseModel):
    """Body for creating / updating a snapshot repository."""

    type: str = Field("fs", description="Repository type (fs, s3, gcs, azure, ...)")
    settings: Dict[str, Any] = Field(default_factory=dict)
    verify: bool = Field(False, description="Verify the repository after creation")


class CreateSnapshotRequest(BaseModel):
    """Body for creating a snapshot."""

    indices: Optional[str] = Field(
        None, description="Comma-separated list of indices / data streams (* = all)"
    )
    ignore_unavailable: bool = Field(
        False, description="Ignore missing / closed indices"
    )
    include_global_state: bool = Field(
        True, description="Store cluster state in the snapshot"
    )
    partial: bool = Field(
        False, description="Allow a partial snapshot when shards are unavailable"
    )
    wait_for_completion: bool = Field(
        False, description="Block until the snapshot finishes"
    )
    metadata: Optional[Dict[str, Any]] = Field(
        None, description="Optional user metadata (< 1024 bytes)"
    )


class RestoreSnapshotRequest(BaseModel):
    """Body for restoring a snapshot."""

    indices: Optional[str] = Field(
        None, description="Comma-separated list of indices to restore"
    )
    ignore_unavailable: bool = Field(
        False, description="Ignore missing indices in the snapshot"
    )
    include_global_state: bool = Field(
        False, description="Restore the cluster state"
    )
    include_aliases: bool = Field(
        True, description="Restore aliases"
    )
    partial: bool = Field(
        False, description="Allow partial restore"
    )
    rename_pattern: Optional[str] = Field(
        None, description="Regex to match index names for renaming"
    )
    rename_replacement: Optional[str] = Field(
        None, description="Replacement pattern for renamed indices"
    )
    index_settings: Optional[Dict[str, Any]] = Field(
        None, description="Settings to override on restore"
    )
    ignore_index_settings: Optional[List[str]] = Field(
        None, description="Settings to remove on restore"
    )
    wait_for_completion: bool = Field(
        False, description="Block until the restore finishes"
    )


class CloneSnapshotRequest(BaseModel):
    """Body for cloning a snapshot."""

    target_snapshot: str = Field(..., description="Name of the new cloned snapshot")
    indices: str = Field(
        ..., description="Comma-separated list of indices to clone"
    )


# ---------------------------------------------------------------------------
# Cat endpoints (tabular helpers)
# ---------------------------------------------------------------------------
class CatResult(BaseModel):
    rows: List[Dict[str, Any]]


# ---------------------------------------------------------------------------
# Allocations / Count
# ---------------------------------------------------------------------------
class AllocationInfo(BaseModel):
    allocations: List[Dict[str, Any]] = Field(default_factory=list)


class CountResult(BaseModel):
    count: int
    shards: Dict[str, Any] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Search / Documents
# ---------------------------------------------------------------------------
class SearchResponse(BaseModel):
    took: int
    timed_out: bool
    hits: Dict[str, Any]
    aggregations: Optional[Dict[str, Any]] = None