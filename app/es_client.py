"""Elasticsearch client management with lazy initialization and error handling."""
import logging
from typing import Any, Dict, Optional

from elasticsearch import AsyncElasticsearch, AuthenticationException, Elasticsearch

from app.config import settings

logger = logging.getLogger(__name__)


class ESClient:
    """Wrapper that provides both async and sync Elasticsearch clients."""

    def __init__(self) -> None:
        self._async_client: Optional[AsyncElasticsearch] = None
        self._sync_client: Optional[Elasticsearch] = None

    # ------------------------------------------------------------------
    # Client configuration helpers
    # ------------------------------------------------------------------
    def _build_kwargs(self) -> Dict[str, Any]:
        kwargs: Dict[str, Any] = {
            "request_timeout": settings.elasticsearch_request_timeout,
            "verify_certs": settings.elasticsearch_verify_certs,
        }

        # Cloud ID takes precedence over host URLs
        if settings.elasticsearch_cloud_id:
            kwargs["cloud_id"] = settings.elasticsearch_cloud_id
        else:
            kwargs["hosts"] = settings.hosts

        # API key auth preferred over basic auth
        if settings.elasticsearch_api_key:
            kwargs["api_key"] = settings.elasticsearch_api_key
        elif settings.elasticsearch_username and settings.elasticsearch_password:
            kwargs["basic_auth"] = (
                settings.elasticsearch_username,
                settings.elasticsearch_password,
            )

        if settings.elasticsearch_ca_certs:
            kwargs["ca_certs"] = settings.elasticsearch_ca_certs

        # Mutual TLS — client certificate & key
        if settings.elasticsearch_client_cert:
            kwargs["client_cert"] = settings.elasticsearch_client_cert
        if settings.elasticsearch_client_key:
            kwargs["client_key"] = settings.elasticsearch_client_key

        return kwargs

    # ------------------------------------------------------------------
    # Async client (used by FastAPI endpoints)
    # ------------------------------------------------------------------
    @property
    def async_client(self) -> AsyncElasticsearch:
        if self._async_client is None:
            kwargs = self._build_kwargs()
            logger.info(
                "Creating async Elasticsearch client for hosts=%s",
                kwargs.get("hosts", kwargs.get("cloud_id")),
            )
            self._async_client = AsyncElasticsearch(**kwargs)
        return self._async_client

    # ------------------------------------------------------------------
    # Sync client (used for startup health checks)
    # ------------------------------------------------------------------
    @property
    def sync_client(self) -> Elasticsearch:
        if self._sync_client is None:
            kwargs = self._build_kwargs()
            self._sync_client = Elasticsearch(**kwargs)
        return self._sync_client

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------
    async def close(self) -> None:
        if self._async_client is not None:
            await self._async_client.close()
            self._async_client = None
        if self._sync_client is not None:
            self._sync_client.close()
            self._sync_client = None

    async def ping(self) -> bool:
        """Check whether the cluster is reachable and credentials are valid."""
        try:
            return bool(await self.async_client.ping())
        except AuthenticationException as exc:
            logger.error("Elasticsearch authentication failed: %s", exc)
            return False
        except Exception as exc:  # noqa: BLE001
            logger.error("Elasticsearch ping failed: %s", exc)
            return False


# Singleton instance used across the application
es_client = ESClient()