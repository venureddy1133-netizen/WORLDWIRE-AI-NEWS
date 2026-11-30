import hmac
import ipaddress
import socket
import time
from collections import defaultdict, deque
from typing import Deque, Dict
from urllib.parse import urlparse

from fastapi import Header, HTTPException, Request, status
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.config import get_settings

BLOCKED_HOSTS = {"localhost", "127.0.0.1", "0.0.0.0", "::1", "metadata.google.internal", "169.254.169.254"}


def validate_safe_external_url(url: str, resolve_dns: bool = False) -> str:
    """Validate that a URL is an http/https public URL and not an SSRF/XSS vector."""
    if not url or len(url) > 2048:
        raise ValueError("URL is empty or exceeds maximum length.")

    parsed = urlparse(url.strip())
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Only http and https URLs are permitted.")
    if not parsed.hostname:
        raise ValueError("URL must include a valid hostname.")

    host = parsed.hostname.lower()
    if host in BLOCKED_HOSTS or host.endswith(".local") or host.endswith(".internal"):
        raise ValueError("Private or local network hosts are not allowed.")

    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise ValueError("Non-public IP addresses are not allowed.")
    except ValueError as exc:
        if "Non-public IP" in str(exc):
            raise
        if resolve_dns:
            try:
                for info in socket.getaddrinfo(host, None):
                    addr = ipaddress.ip_address(info[4][0])
                    if addr.is_private or addr.is_loopback or addr.is_link_local or addr.is_reserved:
                        raise ValueError("Hostname resolves to a non-public IP address.")
            except socket.gaierror:
                pass

    return url.strip()


def require_admin_key(request: Request, x_admin_key: str = Header(default="", alias="X-Admin-Key")) -> None:
    settings = getattr(request.app.state, "settings", None) or get_settings()
    if not x_admin_key or not hmac.compare_digest(x_admin_key, settings.admin_api_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Valid X-Admin-Key header is required for administrative operations.",
        )


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Lightweight sliding-window per-IP rate limiter for API routes."""

    def __init__(self, app, max_requests_per_minute: int = 120):
        super().__init__(app)
        self.max_requests = max_requests_per_minute
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        if not request.url.path.startswith("/api/"):
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        window = self._hits[client_ip]
        while window and now - window[0] > 60.0:
            window.popleft()

        if len(window) >= self.max_requests:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please wait before sending more requests."},
            )
        window.append(now)
        return await call_next(request)
