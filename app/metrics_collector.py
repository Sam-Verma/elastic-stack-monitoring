"""Background task that periodically snapshots JVM metrics into the store.

Started/stopped via the FastAPI lifespan so it runs for the entire lifetime
of the application and shuts down cleanly on exit.
"""
from __future__ import annotations

import asyncio
import logging
from typing import Optional

from app.config import settings
from app.es_client import es_client
from app.metrics_store import metrics_store

logger = logging.getLogger(__name__)


class MetricsCollector:
    """Async loop that polls ``nodes.stats`` and records JVM snapshots."""

    def __init__(self) -> None:
        self._task: Optional[asyncio.Task] = None
        self._stop_event = asyncio.Event()

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------
    def start(self) -> None:
        if not settings.metrics_enabled:
            logger.info("Metrics collector disabled (metrics_enabled=false)")
            return
        if self._task is not None:
            return
        self._stop_event.clear()
        self._task = asyncio.create_task(self._run(), name="metrics-collector")
        logger.info(
            "Metrics collector started (interval=%ss, db=%s)",
            settings.metrics_collection_interval_seconds,
            settings.metrics_db_path,
        )

    async def stop(self) -> None:
        if self._task is None:
            return
        self._stop_event.set()
        self._task.cancel()
        try:
            await self._task
        except asyncio.CancelledError:
            pass
        self._task = None
        logger.info("Metrics collector stopped")

    # ------------------------------------------------------------------
    # Main loop
    # ------------------------------------------------------------------
    async def _run(self) -> None:
        interval = max(10, settings.metrics_collection_interval_seconds)
        prune_every = max(1, 3600 // interval)  # prune roughly once per hour
        iteration = 0

        while not self._stop_event.is_set():
            try:
                await self._collect_once()
            except Exception as exc:  # noqa: BLE001
                logger.warning("Metrics collection failed: %s", exc)

            iteration += 1
            if iteration % prune_every == 0:
                try:
                    metrics_store.prune(settings.metrics_retention_days)
                except Exception as exc:  # noqa: BLE001
                    logger.warning("Metrics prune failed: %s", exc)

            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=interval)
            except asyncio.TimeoutError:
                pass  # interval elapsed — loop again

    # ------------------------------------------------------------------
    # Single collection tick
    # ------------------------------------------------------------------
    async def _collect_once(self) -> None:
        if not await es_client.ping():
            logger.debug("Skipping metrics collection — ES unreachable")
            return

        stats = await es_client.async_client.nodes.stats(node_id="_all", metric="jvm")
        stats = dict(stats)
        cluster_name = stats.get("cluster_name", "")
        nodes_body = stats.get("nodes", {})
        rows = metrics_store.record_jvm_snapshot(nodes_body, cluster_name=cluster_name)
        logger.debug("Recorded JVM snapshot: %d nodes", rows)


# Singleton ------------------------------------------------------------------
metrics_collector = MetricsCollector()