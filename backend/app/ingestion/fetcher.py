import asyncio
import logging
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import List, Optional, Tuple

import feedparser
import httpx

from app.config import Settings
from app.models.entities import Publisher
from app.utils.security import validate_safe_external_url
from app.utils.text import sanitize_html

logger = logging.getLogger(__name__)


@dataclass
class RawFeedItem:
    headline: str
    description: str
    url: str
    published_at: datetime
    image_url: Optional[str] = None
    language: Optional[str] = None


def _parse_entry_datetime(entry) -> datetime:
    for field in ("published_parsed", "updated_parsed"):
        parsed = entry.get(field)
        if parsed:
            try:
                return datetime(*parsed[:6], tzinfo=timezone.utc)
            except (TypeError, ValueError):
                pass
    for field in ("published", "updated"):
        raw = entry.get(field)
        if raw:
            try:
                dt = parsedate_to_datetime(raw)
                return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
            except (TypeError, ValueError):
                pass
    return datetime.now(timezone.utc)


def _extract_image_url(entry) -> Optional[str]:
    media = entry.get("media_content") or entry.get("media_thumbnail") or []
    for item in media:
        candidate = item.get("url")
        if candidate:
            try:
                return validate_safe_external_url(candidate)
            except ValueError:
                pass
    for enc in entry.get("enclosures", []):
        if str(enc.get("type", "")).startswith("image/") and enc.get("href"):
            try:
                return validate_safe_external_url(enc["href"])
            except ValueError:
                pass
    return None


def _parse_gdelt_datetime(raw: str | None) -> datetime:
    if not raw:
        return datetime.now(timezone.utc)
    for fmt in ("%Y%m%dT%H%M%SZ", "%Y%m%d%H%M%S"):
        try:
            return datetime.strptime(raw, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return datetime.now(timezone.utc)


async def fetch_source_items(
    publisher: Publisher,
    settings: Settings,
    client: Optional[httpx.AsyncClient] = None,
) -> Tuple[List[RawFeedItem], int, float]:
    """Fetch items from an RSS, Atom, or GDELT source with timeouts & retries."""
    validate_safe_external_url(publisher.feed_url)
    headers = {
        "User-Agent": settings.user_agent,
        "Accept": "application/rss+xml, application/atom+xml, application/xml, application/json, text/xml;q=0.9, */*;q=0.8",
    }

    owns_client = client is None
    if owns_client:
        client = httpx.AsyncClient(
            timeout=httpx.Timeout(settings.ingestion_timeout_seconds),
            follow_redirects=True,
            headers=headers,
        )

    last_exc: Optional[Exception] = None
    try:
        for attempt in range(settings.ingestion_max_retries + 1):
            start = time.perf_counter()
            try:
                resp = await client.get(publisher.feed_url, headers=headers)
                latency_ms = (time.perf_counter() - start) * 1000.0
                if resp.status_code >= 500 and attempt < settings.ingestion_max_retries:
                    await asyncio.sleep(0.5 * (2**attempt))
                    continue
                resp.raise_for_status()

                if publisher.feed_type == "gdelt":
                    items = _parse_gdelt_response(resp, publisher, settings.ingestion_max_items_per_source)
                else:
                    items = _parse_rss_atom(resp.text, publisher, settings.ingestion_max_items_per_source)
                return items, resp.status_code, latency_ms
            except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError) as exc:
                last_exc = exc
                status_code = exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else None
                if status_code and 400 <= status_code < 500 and status_code != 429:
                    raise
                if attempt < settings.ingestion_max_retries:
                    await asyncio.sleep(0.5 * (2**attempt))
                    continue
                raise
        raise last_exc or RuntimeError("Unknown fetch failure")
    finally:
        if owns_client:
            await client.aclose()


def _parse_rss_atom(xml_text: str, publisher: Publisher, limit: int) -> List[RawFeedItem]:
    parsed = feedparser.parse(xml_text)
    items: List[RawFeedItem] = []
    for entry in parsed.entries[:limit]:
        headline = sanitize_html(entry.get("title", ""))
        link = (entry.get("link") or "").strip()
        if not headline or not link:
            continue
        try:
            safe_link = validate_safe_external_url(link)
        except ValueError:
            continue

        raw_desc = entry.get("summary") or entry.get("description") or ""
        if not raw_desc and entry.get("content"):
            raw_desc = entry["content"][0].get("value", "")
        description = sanitize_html(raw_desc)[:1200]

        items.append(
            RawFeedItem(
                headline=headline[:500],
                description=description,
                url=safe_link,
                published_at=_parse_entry_datetime(entry),
                image_url=_extract_image_url(entry),
                language=publisher.language,
            )
        )
    return items


def _parse_gdelt_response(resp: httpx.Response, publisher: Publisher, limit: int) -> List[RawFeedItem]:
    data = resp.json()
    articles = data.get("articles", []) if isinstance(data, dict) else []
    items: List[RawFeedItem] = []
    for row in articles[:limit]:
        headline = sanitize_html(row.get("title", ""))
        link = (row.get("url") or "").strip()
        if not headline or not link:
            continue
        try:
            safe_link = validate_safe_external_url(link)
        except ValueError:
            continue
        image_url = None
        if row.get("socialimage"):
            try:
                image_url = validate_safe_external_url(row["socialimage"])
            except ValueError:
                image_url = None

        domain = sanitize_html(row.get("domain", ""))
        country = sanitize_html(row.get("sourcecountry", ""))
        desc = f"Indexed via GDELT from {domain}" + (f" ({country})." if country else ".")
        items.append(
            RawFeedItem(
                headline=headline[:500],
                description=desc,
                url=safe_link,
                published_at=_parse_gdelt_datetime(row.get("seendate")),
                image_url=image_url,
                language=publisher.language,
            )
        )
    return items
