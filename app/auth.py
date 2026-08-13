"""Authentication module — JWT-based auth for dashboard and API."""
import jwt
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel

from app.config import settings


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    username: str


# ---------------------------------------------------------------------------
# JWT helpers
# ---------------------------------------------------------------------------
security = HTTPBearer(auto_error=False)


def create_access_token(username: str) -> str:
    """Create a JWT access token for the given username."""
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.jwt_expire_minutes
    )
    payload = {
        "sub": username,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Optional[str]:
    """Decode and verify a JWT token. Returns username or None."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
        return payload.get("sub")
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None


def verify_credentials(username: str, password: str) -> bool:
    """Check username/password against configured dashboard users."""
    users = settings.dashboard_user_dict
    return username in users and users[username] == password


# ---------------------------------------------------------------------------
# Dependency
# ---------------------------------------------------------------------------
async def require_auth(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> str:
    """FastAPI dependency that enforces JWT authentication.

    Returns the authenticated username on success.
    Raises 401 if auth is enabled and no valid token is provided.
    """
    if not settings.auth_enabled:
        return "anonymous"

    if credentials is None or credentials.credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )

    username = decode_access_token(credentials.credentials)
    if username is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return username


# ---------------------------------------------------------------------------
# Router
# ---------------------------------------------------------------------------
router = APIRouter(tags=["auth"])


@router.post("/api/v1/auth/login", response_model=TokenResponse)
async def login(body: LoginRequest):
    """Authenticate and return a JWT token."""
    if not verify_credentials(body.username, body.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    token = create_access_token(body.username)
    return TokenResponse(
        access_token=token,
        expires_in=settings.jwt_expire_minutes * 60,
        username=body.username,
    )


@router.get("/api/v1/auth/verify")
async def verify_token(username: str = Depends(require_auth)):
    """Verify the current token is valid."""
    return {"authenticated": True, "username": username}


@router.post("/api/v1/auth/logout")
async def logout():
    """Logout endpoint (client-side token removal).

    Since JWT is stateless, the server simply acknowledges the logout.
    The client must delete the token from storage.
    """
    return {"success": True, "message": "Logged out successfully"}