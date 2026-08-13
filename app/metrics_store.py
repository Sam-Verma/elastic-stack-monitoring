"""SQLite-backed time-series store for JVM (and other) metrics.

This module provides a lightweight, dependency-free persistence layer that
captures periodic snapshots of Elasticsearch node metrics so the dashboard
can render Kibana-style trend charts (min / avg / max over time).

The store is intentionally simple: one row per (timestamp, node_id) pair.
Aggregation (minute/hour/day) is performed at query time with SQL.
"""
from __future__ import annotations

import logging
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.config import settings

logger = logging.getLogger(__name__)

_LOCK = threading.Lock()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _to_iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


class MetricsStore:
    """Thread-safe wrapper around a SQLite database for metrics history."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._local = threading.local()
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._init_db()

    # ------------------------------------------------------------------
    # Connection management
    # ------------------------------------------------------------------
    def _get_conn(self) -> sqlite3.Connection:
        """Return a thread-local connection (creates one if needed)."""
        conn = getattr(self._local, "conn", None)
        if conn is None:
            conn = sqlite3.connect(self.db_path, timeout=30, check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=NORMAL")
            self._local.conn = conn
        return conn

    @contextmanager
    def _cursor(self):
        conn = self._get_conn()
        cur = conn.cursor()
        try:
            yield cur
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            cur.close()

    # ------------------------------------------------------------------
    # Schema
    # ------------------------------------------------------------------
    def _init_db(self) -> None:
        with self._cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS jvm_metrics (
                    id              INTEGER PRIMARY KEY AUTOINCREMENT,
                    timestamp       TEXT    NOT NULL,
                    epoch_seconds   REAL    NOT NULL,
                    node_id         TEXT    NOT NULL,
                    node_name       TEXT,
                    cluster_name    TEXT,
                    heap_used_in_bytes      INTEGER,
                    heap_max_in_bytes       INTEGER,
                    heap_used_percent       REAL,
                    non_heap_used_in_bytes  INTEGER,
                    young_gc_count          INTEGER,
                    old_gc_count            INTEGER,
                    young_gc_time_ms        INTEGER,
                    old_gc_time_ms          INTEGER,
                    thread_count            INTEGER
                )
                """
            )
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_jvm_ts ON jvm_metrics(epoch_seconds)"
            )
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_jvm_node ON jvm_metrics(node_id)"
            )
            cur.execute(
                "CREATE INDEX IF NOT EXISTS idx_jvm_node_ts "
                "ON jvm_metrics(node_id, epoch_seconds)"
            )
        logger.info("Metrics store initialised at %s", self.db_path)

    # ------------------------------------------------------------------
    # Writes
    # ------------------------------------------------------------------
    def record_jvm_snapshot(self, nodes_data: Dict[str, Any], cluster_name: str = "") -> int:
        """Persist one snapshot of JVM metrics for every node.

        ``nodes_data`` is expected to be the ``nodes`` dict from
        ``nodes.stats(metric='jvm')`` keyed by node id.
        """
        now = _utcnow()
        ts = _to_iso(now)
        epoch = now.timestamp()
        rows = 0

        with _LOCK, self._cursor() as cur:
            for node_id, info in (nodes_data or {}).items():
                jvm = info.get("jvm", {}) or {}
                mem = jvm.get("mem", {}) or {}
                gc = jvm.get("gc", {}) or {}
                collectors = gc.get("collectors", {}) or {}
                young = collectors.get("young", {}) or {}
                old = collectors.get("old", {}) or {}
                threads = jvm.get("threads", {}) or {}

                cur.execute(
                    """
                    INSERT INTO jvm_metrics (
                        timestamp, epoch_seconds, node_id, node_name, cluster_name,
                        heap_used_in_bytes, heap_max_in_bytes, heap_used_percent,
                        non_heap_used_in_bytes, young_gc_count, old_gc_count,
                        young_gc_time_ms, old_gc_time_ms, thread_count
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        ts,
                        epoch,
                        node_id,
                        info.get("name"),
                        cluster_name or "",
                        int(mem.get("heap_used_in_bytes") or 0),
                        int(mem.get("heap_max_in_bytes") or 0),
                        float(mem.get("heap_used_percent") or 0),
                        int(mem.get("non_heap_used_in_bytes") or 0),
                        int(young.get("collection_count") or 0),
                        int(old.get("collection_count") or 0),
                        int(young.get("collection_time_in_millis") or 0),
                        int(old.get("collection_time_in_millis") or 0),
                        int(threads.get("count") or 0),
                    ),
                )
                rows += 1
        return rows

    # ------------------------------------------------------------------
    # Reads
    # ------------------------------------------------------------------
    @staticmethod
    def _interval_fmt(interval: str) -> str:
        """Return a SQLite time-bucket expression for the given interval.

        Supported intervals: ``minute``, ``hour``, ``day``.
        """
        interval = (interval or "hour").lower()
        if interval == "minute":
            # YYYY-MM-DDTHH:MM
            return "strftime('%Y-%m-%dT%H:%M', timestamp) || 'Z'"
        if interval == "day":
            return "strftime('%Y-%m-%d', timestamp)"
        # default: hour
        return "strftime('%Y-%m-%dT%H', timestamp) || ':00Z'"

    def query_jvm_trend(
        self,
        node_id: Optional[str] = None,
        interval: str = "hour",
        since: Optional[float] = None,
        until: Optional[float] = None,
    ) -> List[Dict[str, Any]]:
        """Return aggregated JVM heap metrics grouped by time bucket.

        Parameters
        ----------
        node_id
            Filter to a single node (``None`` aggregates across all nodes).
        interval
            ``minute``, ``hour`` or ``day``.
        since / until
            Epoch-second bounds.  If omitted, defaults to last 24 h / now.
        """
        bucket_expr = self._interval_fmt(interval)
        now = _utcnow()
        since_epoch = since if since is not None else (now - timedelta(days=1)).timestamp()
        until_epoch = until if until is not None else now.timestamp()

        params: List[Any] = [since_epoch, until_epoch]
        node_clause = ""
        if node_id:
            node_clause = " AND node_id = ?"
            params.append(node_id)

        sql = (
            f"SELECT {bucket_expr} AS bucket, "
            f"       AVG(heap_used_percent)      AS avg_heap_percent, "
            f"       MIN(heap_used_percent)      AS min_heap_percent, "
            f"       MAX(heap_used_percent)      AS max_heap_percent, "
            f"       AVG(heap_used_in_bytes)     AS avg_heap_used_bytes, "
            f"       MIN(heap_used_in_bytes)     AS min_heap_used_bytes, "
            f"       MAX(heap_used_in_bytes)     AS max_heap_used_bytes, "
            f"       AVG(heap_max_in_bytes)      AS avg_heap_max_bytes, "
            f"       AVG(non_heap_used_in_bytes) AS avg_non_heap_bytes, "
            f"       MAX(thread_count)           AS max_threads, "
            f"       COUNT(*)                    AS samples "
            f"FROM jvm_metrics "
            f"WHERE epoch_seconds >= ? AND epoch_seconds <= ?{node_clause} "
            f"GROUP BY bucket ORDER BY bucket ASC"
        )

        with self._cursor() as cur:
            cur.execute(sql, params)
            return [dict(r) for r in cur.fetchall()]

    def query_jvm_trend_per_node(
        self,
        interval: str = "hour",
        since: Optional[float] = None,
        until: Optional[float] = None,
    ) -> Dict[str, List[Dict[str, Any]]]:
        """Like ``query_jvm_trend`` but returns a per-node breakdown."""
        bucket_expr = self._interval_fmt(interval)
        now = _utcnow()
        since_epoch = since if since is not None else (now - timedelta(days=1)).timestamp()
        until_epoch = until if until is not None else now.timestamp()

        sql = (
            f"SELECT node_id, node_name, {bucket_expr} AS bucket, "
            f"       AVG(heap_used_percent)  AS avg_heap_percent, "
            f"       MIN(heap_used_percent)  AS min_heap_percent, "
            f"       MAX(heap_used_percent)  AS max_heap_percent, "
            f"       AVG(heap_used_in_bytes) AS avg_heap_used_bytes, "
            f"       MIN(heap_used_in_bytes) AS min_heap_used_bytes, "
            f"       MAX(heap_used_in_bytes) AS max_heap_used_bytes, "
            f"       AVG(heap_max_in_bytes)  AS avg_heap_max_bytes "
            f"FROM jvm_metrics "
            f"WHERE epoch_seconds >= ? AND epoch_seconds <= ? "
            f"GROUP BY node_id, bucket ORDER BY node_id, bucket ASC"
        )

        out: Dict[str, List[Dict[str, Any]]] = {}
        with self._cursor() as cur:
            cur.execute(sql, [since_epoch, until_epoch])
            for row in cur.fetchall():
                d = dict(row)
                nid = d.pop("node_id")
                d.pop("node_name")
                out.setdefault(nid, []).append(d)
        return out

    def list_nodes(self) -> List[Dict[str, Any]]:
        """Return distinct nodes that have historical data."""
        sql = (
            "SELECT node_id, MAX(node_name) AS node_name "
            "FROM jvm_metrics GROUP BY node_id ORDER BY node_name"
        )
        with self._cursor() as cur:
            cur.execute(sql)
            return [dict(r) for r in cur.fetchall()]

    def latest_snapshot_time(self) -> Optional[str]:
        with self._cursor() as cur:
            cur.execute("SELECT MAX(timestamp) AS ts FROM jvm_metrics")
            row = cur.fetchone()
            return row["ts"] if row else None

    # ------------------------------------------------------------------
    # Maintenance
    # ------------------------------------------------------------------
    def prune(self, retention_days: int) -> int:
        """Delete rows older than ``retention_days``. Returns count deleted."""
        cutoff = (_utcnow() - timedelta(days=retention_days)).timestamp()
        with self._cursor() as cur:
            cur.execute(
                "DELETE FROM jvm_metrics WHERE epoch_seconds < ?", (cutoff,)
            )
            deleted = cur.rowcount
        if deleted:
            logger.info("Pruned %d old JVM metric rows (>%d days)", deleted, retention_days)
        return deleted


# Singleton ------------------------------------------------------------------
metrics_store = MetricsStore(settings.metrics_db_path)