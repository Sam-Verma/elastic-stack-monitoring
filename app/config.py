"""Application configuration using pydantic-settings."""
from typing import List, Optional, Union

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Elasticsearch connection
    elasticsearch_url: str = "http://localhost:9200"
    elasticsearch_username: Optional[str] = "elastic"
    elasticsearch_password: Optional[str] = None
    elasticsearch_api_key: Optional[str] = None
    elasticsearch_cloud_id: Optional[str] = None
    elasticsearch_verify_certs: bool = True
    elasticsearch_ca_certs: Optional[str] = None
    elasticsearch_client_cert: Optional[str] = None
    elasticsearch_client_key: Optional[str] = None

    # Comma separated list of URLs for sniffing / multiple hosts
    elasticsearch_hosts: Optional[str] = None

    # Request timeouts (seconds)
    elasticsearch_request_timeout: int = 30

    # ── Metrics history (for trend charts) ──────────────────────────────
    # Directory where the SQLite metrics database is stored.
    metrics_db_path: str = "data/metrics.db"
    # How often (seconds) the background collector snapshots JVM metrics.
    metrics_collection_interval_seconds: int = 60
    # Enable/disable the background metrics collector.
    metrics_enabled: bool = True
    # How many days of history to retain (older rows are pruned).
    metrics_retention_days: int = 90

    # API settings
    app_name: str = "Elastic Stack Monitoring"
    app_version: str = "1.0.0"
    api_prefix: str = "/api/v1"
    debug: bool = False

    # CORS
    cors_origins: str = "*"

    # Authentication
    auth_enabled: bool = True
    jwt_secret_key: str = "change-me-in-production-please-use-a-long-random-string"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440  # 24 hours
    # Default dashboard credentials (comma-separated: user1:pass1,user2:pass2)
    dashboard_users: str = "admin:admin"

    @field_validator("elasticsearch_url", mode="before")
    @classmethod
    def strip_url(cls, v: str) -> str:
        if isinstance(v, str):
            return v.rstrip("/")
        return v

    @property
    def hosts(self) -> Union[str, List[str]]:
        """Return list of hosts to connect to."""
        if self.elasticsearch_hosts:
            return [
                h.strip().rstrip("/")
                for h in self.elasticsearch_hosts.split(",")
                if h.strip()
            ]
        return self.elasticsearch_url

    @property
    def cors_origin_list(self) -> List[str]:
        if self.cors_origins == "*":
            return ["*"]
        return [
            o.strip() for o in self.cors_origins.split(",") if o.strip()
        ]

    @property
    def dashboard_user_dict(self) -> dict:
        """Parse dashboard_users into {username: password} dict."""
        result = {}
        if self.dashboard_users:
            for pair in self.dashboard_users.split(","):
                pair = pair.strip()
                if ":" in pair:
                    user, pwd = pair.split(":", 1)
                    result[user.strip()] = pwd.strip()
        return result


settings = Settings()