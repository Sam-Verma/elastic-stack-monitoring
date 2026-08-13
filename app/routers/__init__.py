"""Routers package for Elastic Stack Monitoring."""
from app.routers import cluster, indices, jvm, nodes, shards, snapshots, tasks

__all__ = [
    "cluster",
    "indices",
    "jvm",
    "nodes",
    "shards",
    "snapshots",
    "tasks",
]