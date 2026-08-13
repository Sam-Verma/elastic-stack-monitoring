"""FastAPI application entrypoint for Elastic Stack Monitoring."""
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from app.auth import router as auth_router
from app.config import settings
from app.es_client import es_client
from app.metrics_collector import metrics_collector
from app.routers import cat, cluster, indices, jvm, nodes, shards, snapshots, tasks
from app.schemas import ApiResponse

logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application startup & shutdown lifecycle."""
    logger.info("Starting %s v%s", settings.app_name, settings.app_version)
    reachable = await es_client.ping()
    if reachable:
        logger.info("Elasticsearch cluster reachable at %s", settings.hosts)
    else:
        logger.warning(
            "Elasticsearch cluster not reachable at %s — endpoints will "
            "return 502 until a connection can be established.",
            settings.hosts,
        )
    # Start background metrics collector (for trend charts)
    metrics_collector.start()
    yield
    logger.info("Shutting down — stopping metrics collector & closing ES clients")
    await metrics_collector.stop()
    await es_client.close()


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "A custom Elasticsearch cluster monitoring API that exposes "
        "cluster, nodes, indices, shards, JVM, tasks and snapshot "
        "endpoints — similar to Kibana Stack Monitoring."
    ),
    lifespan=lifespan,
)

# CORS ------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Auth middleware -------------------------------------------------------
@app.middleware("http")
async def auth_middleware(request: Request, call_next):
    """Enforce JWT authentication on API routes when auth is enabled."""
    if not settings.auth_enabled:
        return await call_next(request)

    path = request.url.path

    # Public paths — no auth required
    # Prefix-based public paths
    public_prefixes = [
        "/login",
        "/static",
        "/api/v1/auth/login",
        "/api/v1/auth/logout",
        "/docs",
        "/redoc",
        "/openapi.json",
        "/favicon.ico",
    ]
    # Exact-match public paths
    exact_public = {"/", "/api", "/health", "/favicon.ico", "/login"}
    if path in exact_public or any(path.startswith(p) for p in public_prefixes):
        return await call_next(request)

    # Protect /api/v1/* routes (except auth endpoints)
    if path.startswith("/api/v1/") and not path.startswith("/api/v1/auth/"):
        auth_header = request.headers.get("Authorization")
        if not auth_header or not auth_header.startswith("Bearer "):
            return JSONResponse(
                status_code=401,
                content={"success": False, "message": "Not authenticated"},
            )
        token = auth_header.split(" ", 1)[1]
        from app.auth import decode_access_token

        username = decode_access_token(token)
        if username is None:
            return JSONResponse(
                status_code=401,
                content={"success": False, "message": "Invalid or expired token"},
            )

    return await call_next(request)


# Static files & dashboard ---------------------------------------------
STATIC_DIR = Path(__file__).parent / "static"
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


# Routers ---------------------------------------------------------------
prefix = settings.api_prefix
app.include_router(auth_router)
app.include_router(cluster.router, prefix=prefix)
app.include_router(nodes.router, prefix=prefix)
app.include_router(indices.router, prefix=prefix)
app.include_router(shards.router, prefix=prefix)
app.include_router(jvm.router, prefix=prefix)
app.include_router(tasks.router, prefix=prefix)
app.include_router(snapshots.router, prefix=prefix)
app.include_router(cat.router, prefix=prefix)


# Root & health ---------------------------------------------------------
@app.get("/login", response_class=HTMLResponse)
async def login_page() -> HTMLResponse:
    """Serve the login page."""
    login_path = STATIC_DIR / "login.html"
    if login_path.exists():
        return HTMLResponse(login_path.read_text(encoding="utf-8"))
    return HTMLResponse("<h1>Login page not found</h1>", status_code=404)


@app.get("/", response_class=HTMLResponse)
async def root() -> HTMLResponse:
    """Serve the monitoring dashboard at the root URL."""
    index_path = STATIC_DIR / "index.html"
    if index_path.exists():
        return HTMLResponse(index_path.read_text(encoding="utf-8"))
    return HTMLResponse(
        "<h1>Dashboard not found</h1><p>Static files are missing.</p>",
        status_code=404,
    )


@app.get("/favicon.ico")
async def favicon():
    """Serve the SVG favicon (referenced by browsers and the auth allow-list)."""
    favicon_path = STATIC_DIR / "favicon.svg"
    if favicon_path.exists():
        return Response(
            content=favicon_path.read_text(encoding="utf-8"),
            media_type="image/svg+xml",
        )
    return Response(status_code=404)


@app.get("/api", response_model=ApiResponse)
async def api_info() -> ApiResponse:
    """API metadata endpoint."""
    return ApiResponse(
        data={
            "app": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
            "redoc": "/redoc",
            "api_prefix": settings.api_prefix,
            "auth_enabled": settings.auth_enabled,
        }
    )


@app.get("/health", response_model=ApiResponse)
async def health() -> ApiResponse:
    """Health check — verifies connectivity to Elasticsearch."""
    reachable = await es_client.ping()
    return ApiResponse(
        success=reachable,
        message="healthy" if reachable else "elasticsearch unreachable",
        data={"elasticsearch_reachable": reachable},
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.debug,
    )