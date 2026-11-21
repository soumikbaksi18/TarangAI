"""One pooled HTTP client per event loop, so every Sarvam call reuses warm TLS connections.

Opening a fresh httpx.AsyncClient per request costs a DNS lookup plus a TCP and TLS handshake every time
(often 100–300 ms each); a voice turn makes several such calls back to back.
"""

import asyncio
from contextlib import asynccontextmanager

import httpx

_clients: dict[int, httpx.AsyncClient] = {}


def client() -> httpx.AsyncClient:
    loop = id(asyncio.get_running_loop())  # a client must not cross event loops (tests run several)
    c = _clients.get(loop)
    if c is None or c.is_closed:
        c = httpx.AsyncClient(
            timeout=httpx.Timeout(60, connect=10),
            limits=httpx.Limits(max_connections=50, max_keepalive_connections=20, keepalive_expiry=90),
        )
        _clients[loop] = c
    return c


@asynccontextmanager
async def pooled():
    """Drop-in for `async with httpx.AsyncClient() as client:` that keeps the connection open afterwards."""
    yield client()


async def warm(*urls: str) -> None:
    """Open connections ahead of the first real request (best effort)."""
    c = client()
    await asyncio.gather(*(c.head(u) for u in urls), return_exceptions=True)
