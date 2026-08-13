# ─── Builder stage ──────────────────────────────────────────────────────────
FROM python:3.12-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /build

# Install build-time dependencies for any C-extension packages
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies into an isolated prefix so we can copy them
COPY requirements.txt .
RUN pip install --prefix=/install -r requirements.txt

# ─── Runtime stage ──────────────────────────────────────────────────────────
FROM python:3.12-slim AS runtime

LABEL org.opencontainers.image.title="Elastic Stack Monitoring" \
      org.opencontainers.image.description="Custom Elasticsearch cluster monitoring API built with FastAPI" \
      org.opencontainers.image.source="https://gitlab.workstations.chakravyuh.org/shivamk/elastic-stack-monitoring"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/usr/local/bin:$PATH"

WORKDIR /app

# Copy installed Python packages from the builder
COPY --from=builder /install /usr/local

# Create a non-root user for security
RUN groupadd --gid 1000 appuser \
    && useradd --uid 1000 --gid appuser --shell /bin/bash --create-home appuser

# Copy application source
COPY --chown=appuser:appuser . /app

USER appuser

EXPOSE 8000

# Run the FastAPI app with uvicorn (production-style, no --reload)
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]