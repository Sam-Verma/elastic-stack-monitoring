# Elastic Stack Monitoring

A custom **Elasticsearch cluster monitoring** application built with **FastAPI**.
It establishes a connection to one or more Elasticsearch nodes and exposes a
rich set of REST API endpoints — similar to **Kibana Stack Monitoring** — for
inspecting cluster health, nodes, indices, shards, JVM, tasks, snapshots and
templates.

## Features

- **Async Elasticsearch client** with lazy initialization, basic-auth & API-key support
- **Cluster monitoring** — info, health, stats, settings, pending tasks, state, allocation
- **Node monitoring** — info, stats, usage, hot threads, per-node endpoints
- **Index monitoring** — list, get, stats, aliases, mappings, settings, recovery, segments, shard stores, count
- **Shard monitoring** — cat shards, allocation, recovery, segments, unassigned
- **JVM monitoring** — overview, memory, gc, threads, buffer pools, **historical trend charts**
- **Task management** — list, get, cancel
- **Snapshots & repositories** — list/get/verify repositories, list/get snapshots, snapshot status
- **Templates** — index (composable), component, and legacy templates
- **Background metrics collector** — periodically snapshots JVM metrics into SQLite for trend charts
- **Web dashboard** with JWT authentication (login page + monitoring UI)
- **Docker support** — multi-stage Dockerfile, docker-compose with TLS cert mounts & health checks
- **OpenAPI docs** at `/docs` and `/redoc`
- **CORS** configurable via environment variables

## Project structure

```
elastic_stack_monitoring/
├── app/
│   ├── __init__.py
│   ├── main.py                # FastAPI app entrypoint, lifespan, router registration
│   ├── config.py              # Pydantic-settings configuration
│   ├── es_client.py           # Async/sync Elasticsearch client wrapper (singleton)
│   ├── auth.py                # JWT authentication & login/logout endpoints
│   ├── metrics_collector.py   # Background task that snapshots JVM metrics
│   ├── metrics_store.py       # SQLite store for historical JVM metrics
│   ├── schemas.py             # Pydantic response models
│   └── routers/
│       ├── __init__.py
│       ├── cluster.py         # /cluster/* endpoints
│       ├── nodes.py           # /nodes/* endpoints
│       ├── indices.py         # /indices/* endpoints
│       ├── shards.py          # /shards/* endpoints
│       ├── jvm.py             # /jvm/* endpoints
│       ├── tasks.py           # /tasks/* endpoints
│       └── snapshots.py       # /snapshots/* & /templates/* endpoints
├── static/
│   ├── index.html             # Monitoring dashboard
│   ├── login.html             # Login page
│   ├── css/dashboard.css
│   └── js/dashboard.js
├── data/                      # SQLite metrics database (created at runtime)
├── certs/                     # TLS certificates (mounted into container)
├── Dockerfile                 # Multi-stage build (builder + runtime)
├── docker-compose.yml         # Container orchestration with health checks
├── .dockerignore
├── requirements.txt
├── .env.example
└── README.md
```

## Quick start

### Option A — Docker (recommended)

```bash
# 1. Copy .env.example to .env and edit values
cp .env.example .env
# edit .env with your Elasticsearch URL & credentials

# 2. Place TLS certificates in ./certs/ (if using mTLS)
#    certs/ca/ca_chain.crt
#    certs/dashboard.crt
#    certs/dashboard.key

# 3. Build & start the container
sudo docker compose up -d --build

# 4. Open the dashboard
#    http://localhost:8484/
#    Default login: admin / admin (or as configured in .env)
```

The container exposes port **8484** → 8000 internally. It mounts:
- `./certs` → `/app/certs` (read-only) — TLS certificates
- `./data` → `/app/data` — SQLite metrics database (persisted across restarts)

To view logs:
```bash
sudo docker compose logs -f elastic-stack-monitoring
```

To stop:
```bash
sudo docker compose down
```

### Option B — Local development

#### 1. Install dependencies

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

#### 2. Configure

```bash
cp .env.example .env
# edit .env with your Elasticsearch URL & credentials
```

#### 3. Run

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Or directly:

```bash
python -m app.main
```

### Explore

- **Dashboard:** <http://localhost:8484/> (Docker) or <http://localhost:8000/> (local)
- **Interactive docs:** `/docs`
- **ReDoc:** `/redoc`
- **Health check:** `/health`

## Authentication

When `AUTH_ENABLED=true`, the dashboard and all `/api/v1/*` endpoints (except
`/api/v1/auth/*`) require a JWT bearer token.

1. **Login** — `POST /api/v1/auth/login` with JSON body `{"username": "...", "password": "..."}`
2. The response returns a `access_token` (JWT, valid for `JWT_EXPIRE_MINUTES`)
3. Pass the token in the `Authorization: Bearer <token>` header for protected endpoints
4. **Logout** — `POST /api/v1/auth/logout`

Default credentials are set via `DASHBOARD_USERS` (e.g. `admin:admin`).

## API endpoints

All monitoring endpoints are prefixed with `/api/v1`.

### Cluster (`/api/v1/cluster`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/cluster/info` | Basic cluster info |
| GET | `/cluster/health` | Cluster health (level filter) |
| GET | `/cluster/stats` | Aggregated cluster stats |
| GET | `/cluster/settings` | Persistent/transient/default settings |
| GET | `/cluster/pending_tasks` | Pending cluster-state tasks |
| GET | `/cluster/state` | Internal cluster state |
| GET | `/cluster/allocation` | Shard allocation explanation |

### Nodes (`/api/v1/nodes`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/nodes/info` | Node info (version, plugins, settings) |
| GET | `/nodes/stats` | Node stats (jvm, fs, os, indices ...) |
| GET | `/nodes/usage` | Per-node REST action usage |
| GET | `/nodes/hot_threads` | Hot threads |
| GET | `/nodes/{node_id}/info` | Info for a single node |
| GET | `/nodes/{node_id}/stats` | Stats for a single node |

### Indices (`/api/v1/indices`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/indices/` | List all indices |
| GET | `/indices/{index}` | Info for a single index |
| GET | `/indices/{index}/stats` | Index statistics |
| GET | `/indices/{index}/aliases` | Index aliases |
| GET | `/indices/{index}/mappings` | Index mappings |
| GET | `/indices/{index}/settings` | Index settings |
| GET | `/indices/{index}/recovery` | Shard recovery info |
| GET | `/indices/{index}/segments` | Lucene segments |
| GET | `/indices/{index}/shard_stores` | Shard store info |
| GET | `/indices/{index}/count` | Document count |

### Shards (`/api/v1/shards`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/shards/` | cat/shards view |
| GET | `/shards/allocation` | Disk allocation per node |
| GET | `/shards/recovery` | Shard recoveries |
| GET | `/shards/segments` | Low-level segments |
| GET | `/shards/unassigned` | Unassigned shards only |

### JVM (`/api/v1/jvm`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/jvm/` | JVM overview per node |
| GET | `/jvm/memory` | Heap & non-heap memory |
| GET | `/jvm/memory/trend` | Historical heap memory trend (min/avg/max over time) |
| GET | `/jvm/gc` | Garbage collector stats |
| GET | `/jvm/threads` | JVM thread counts |
| GET | `/jvm/buffer_pools` | Direct/mapped buffer pools |

The `/jvm/memory/trend` endpoint accepts query params:
- `interval` — bucket size: `minute`, `hour`, or `day` (default: `hour`)
- `range` — time range: `1h`, `6h`, `24h`, `7d`, `30d`, or `all` (default: `24h`)
- `node_id` — filter to a single node (optional)

### Tasks (`/api/v1/tasks`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/tasks/` | List running tasks |
| GET | `/tasks/{task_id}` | Get a single task |
| POST | `/tasks/{task_id}/cancel` | Cancel a task |

### Snapshots & Templates (`/api/v1/snapshots`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/snapshots/repositories` | List repositories |
| GET | `/snapshots/repositories/{repository}` | Get a repository |
| POST | `/snapshots/repositories/{repository}/verify` | Verify a repository |
| GET | `/snapshots/` | List snapshots |
| GET | `/snapshots/{repository}/{snapshot}` | Get a snapshot |
| GET | `/snapshots/status` | Snapshot status |
| GET | `/snapshots/templates/index` | Index (composable) templates |
| GET | `/snapshots/templates/component` | Component templates |
| GET | `/snapshots/templates/legacy` | Legacy (v1) templates |

## Response format

Every endpoint returns a standard envelope:

```json
{
  "success": true,
  "message": "ok",
  "data": { ... }
}
```

On error the `success` field is `false` and an HTTP error status (typically
`502`) is returned with a detail message.

## Configuration reference

All settings are loaded from environment variables or a `.env` file.
Copy `.env.example` to `.env` and adjust as needed.

### Elasticsearch connection

| Variable | Default | Description |
|----------|---------|-------------|
| `ELASTICSEARCH_URL` | `http://localhost:9200` | Single ES URL |
| `ELASTICSEARCH_HOSTS` | — | Comma-separated list of ES URLs |
| `ELASTICSEARCH_USERNAME` | `elastic` | Basic-auth username |
| `ELASTICSEARCH_PASSWORD` | — | Basic-auth password |
| `ELASTICSEARCH_API_KEY` | — | API key (overrides basic auth) |
| `ELASTICSEARCH_CLOUD_ID` | — | Elastic Cloud ID (overrides URL) |
| `ELASTICSEARCH_VERIFY_CERTS` | `true` | Verify TLS certificates |
| `ELASTICSEARCH_CA_CERTS` | — | Path to CA cert bundle |
| `ELASTICSEARCH_CLIENT_CERT` | — | Path to client certificate (mTLS) |
| `ELASTICSEARCH_CLIENT_KEY` | — | Path to client private key (mTLS) |
| `ELASTICSEARCH_REQUEST_TIMEOUT` | `30` | Request timeout (seconds) |

### Metrics history (background collector)

| Variable | Default | Description |
|----------|---------|-------------|
| `METRICS_DB_PATH` | `data/metrics.db` | SQLite database path for metrics storage |
| `METRICS_COLLECTION_INTERVAL_SECONDS` | `60` | How often to snapshot JVM metrics |
| `METRICS_ENABLED` | `true` | Enable/disable the background collector |
| `METRICS_RETENTION_DAYS` | `90` | Days of history to retain (older rows pruned) |

### API & app settings

| Variable | Default | Description |
|----------|---------|-------------|
| `APP_NAME` | `Elastic Stack Monitoring` | Application name |
| `APP_VERSION` | `1.0.0` | Application version |
| `API_PREFIX` | `/api/v1` | API route prefix |
| `DEBUG` | `false` | Enable debug logging & reload |
| `CORS_ORIGINS` | `*` | Allowed CORS origins (comma-separated or `*`) |

### Dashboard authentication

| Variable | Default | Description |
|----------|---------|-------------|
| `AUTH_ENABLED` | `true` | Enable/disable JWT authentication |
| `JWT_SECRET_KEY` | `change-me-...` | Secret key for signing JWTs |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm |
| `JWT_EXPIRE_MINUTES` | `1440` | Token expiry in minutes (24h default) |
| `DASHBOARD_USERS` | `admin:admin` | Comma-separated `user:pass` pairs |

> **Note:** When running in Docker, the `docker-compose.yml` overrides
> `ELASTICSEARCH_CA_CERTS`, `ELASTICSEARCH_CLIENT_CERT`, and
> `ELASTICSEARCH_CLIENT_KEY` to point to the in-container mount point
> (`/app/certs/...`). Keep your local `.env` paths for local development.

## License

MIT