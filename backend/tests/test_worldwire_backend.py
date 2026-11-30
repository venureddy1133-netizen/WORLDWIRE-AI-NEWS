from datetime import datetime, timezone
from unittest.mock import patch

import httpx
import pytest
from google.genai import errors as genai_errors

from app.ai.gemini_service import GeminiIntelligenceService
from app.config import Settings
from app.ingestion.pipeline import run_ingestion_cycle
from app.models.entities import APIUsageRecord, Article, Event, Publisher, SourceHealth

ADMIN_HEADERS = {"X-Admin-Key": "test-admin-secret"}

SAMPLE_RSS_PUB_A = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Source A</title>
  <item>
    <title>Central Banks Coordinate Emergency Liquidity Facility in Geneva</title>
    <link>https://example.org/news/central-banks-geneva?utm_source=rss</link>
    <description><![CDATA[<p>Central banks announced a coordinated liquidity facility during talks in Geneva.</p>]]></description>
    <pubDate>Sun, 29 Nov 2026 18:00:00 GMT</pubDate>
  </item>
  <item>
    <title>Breaking: Earthquake Triggers Coastal Evacuation Order in Pacific</title>
    <link>https://example.org/news/pacific-earthquake</link>
    <description>Authorities issued precautionary coastal evacuations after a strong tremor.</description>
    <pubDate>Sun, 29 Nov 2026 21:30:00 GMT</pubDate>
  </item>
</channel></rss>"""

SAMPLE_RSS_PUB_B = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Source B</title>
  <item>
    <title>Central Banks Announce Coordinated Liquidity Facility at Geneva Talks</title>
    <link>https://second-publisher.example.net/finance/geneva-liquidity</link>
    <description>Major central banks unveiled a joint liquidity facility following meetings in Geneva.</description>
    <pubDate>Sun, 29 Nov 2026 19:15:00 GMT</pubDate>
  </item>
</channel></rss>"""


def _mock_transport_factory(responses_by_url):
    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url in responses_by_url:
            status_code, body = responses_by_url[url]
            return httpx.Response(status_code=status_code, text=body, request=request)
        return httpx.Response(status_code=500, text="Server error", request=request)

    return httpx.MockTransport(handler)


def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"
    assert data["ai"]["provider"] == "google-gemini"
    assert data["ai"]["ready"] is False
    assert "coverage" in data


def test_taxonomy_endpoints(client):
    assert client.get("/api/regions").status_code == 200
    cats = client.get("/api/categories").json()
    assert len(cats) == 14
    countries = client.get("/api/countries").json()
    assert any(c["code"] == "US" for c in countries)
    us = client.get("/api/countries/US")
    assert us.status_code == 200
    assert us.json()["country"]["code"] == "US"


def test_source_admin_protection_and_crud(client):
    payload = {
        "name": "Example Global Feed",
        "homepage_url": "https://example.org",
        "feed_url": "https://example.org/rss.xml",
        "feed_type": "rss",
        "country_code": "US",
        "region_code": "north-america",
        "default_category_slug": "world",
    }
    assert client.post("/api/sources", json=payload).status_code == 401

    bad_payload = {**payload, "feed_url": "http://127.0.0.1:9000/internal"}
    assert client.post("/api/sources", json=bad_payload, headers=ADMIN_HEADERS).status_code == 400

    created = client.post("/api/sources", json=payload, headers=ADMIN_HEADERS)
    assert created.status_code == 201
    source_id = created.json()["id"]

    updated = client.put(f"/api/sources/{source_id}", json={"is_active": False}, headers=ADMIN_HEADERS)
    assert updated.status_code == 200
    assert updated.json()["is_active"] is False

    deleted = client.delete(f"/api/sources/{source_id}", headers=ADMIN_HEADERS)
    assert deleted.status_code == 200


@pytest.mark.asyncio
async def test_ingestion_deduplication_event_clustering_and_source_failure(db_session, test_settings):
    pubs = db_session.query(Publisher).order_by(Publisher.id.asc()).limit(3).all()
    pub_a, pub_b, pub_fail = pubs[0], pubs[1], pubs[2]

    transport = _mock_transport_factory(
        {
            pub_a.feed_url: (200, SAMPLE_RSS_PUB_A),
            pub_b.feed_url: (200, SAMPLE_RSS_PUB_B),
            pub_fail.feed_url: (503, "Service Unavailable"),
        }
    )

    async with httpx.AsyncClient(transport=transport) as mock_http:
        log1 = await run_ingestion_cycle(
            db_session,
            test_settings,
            trigger_type="manual",
            source_ids=[pub_a.id, pub_b.id, pub_fail.id],
            http_client=mock_http,
        )

    assert log1.status == "partial"
    assert log1.sources_succeeded == 2
    assert log1.sources_failed == 1
    assert log1.articles_stored == 3

    fail_health = db_session.query(SourceHealth).filter(SourceHealth.publisher_id == pub_fail.id).first()
    assert fail_health.consecutive_failures == 1
    assert fail_health.status == "degraded"

    events = db_session.query(Event).all()
    assert len(events) == 1
    assert events[0].article_count == 2
    assert events[0].publisher_count == 2

    async with httpx.AsyncClient(transport=transport) as mock_http:
        log2 = await run_ingestion_cycle(
            db_session,
            test_settings,
            trigger_type="manual",
            source_ids=[pub_a.id, pub_b.id],
            http_client=mock_http,
        )
    assert log2.articles_stored == 0
    assert log2.duplicates_skipped == 3


def test_news_filtering_search_pagination_and_bookmarks(client, db_session):
    pub = db_session.query(Publisher).first()
    for i in range(5):
        db_session.add(
            Article(
                original_headline=f"Quantum Computing Milestone {i}" if i < 3 else f"Regional Trade Update {i}",
                normalized_headline=f"quantum computing milestone {i}" if i < 3 else f"regional trade update {i}",
                description="Detailed coverage from legitimate feed metadata.",
                original_url=f"https://example.org/story-{i}",
                normalized_url=f"https://example.org/story-{i}",
                publisher_id=pub.id,
                country_code=pub.country_code,
                region_code=pub.region_code,
                category_slug="science" if i < 3 else "business",
                published_at=datetime(2026, 11, 29, 12 + i, 0, tzinfo=timezone.utc),
                language="en",
                is_breaking=(i == 0),
                content_hash=f"hash-{i}",
                token_fingerprint="quantum computing milestone",
            )
        )
    db_session.commit()

    page1 = client.get("/api/news?page=1&page_size=2").json()
    assert page1["total"] == 5
    assert len(page1["items"]) == 2
    assert page1["total_pages"] == 3

    sci = client.get("/api/news?category=science").json()
    assert sci["total"] == 3

    brk = client.get("/api/news/breaking").json()
    assert len(brk) == 1

    srch = client.get("/api/search?q=Quantum").json()
    assert srch["total"] == 3

    art_id = page1["items"][0]["id"]
    bm_add = client.post("/api/bookmarks", json={"article_id": art_id, "notes": "Important"})
    assert bm_add.status_code == 201
    assert len(client.get("/api/bookmarks").json()) == 1
    assert client.delete(f"/api/bookmarks/{art_id}").status_code == 200
    assert len(client.get("/api/bookmarks").json()) == 0


def test_gemini_disabled_mode_does_not_fabricate_fallbacks(client, db_session):
    pub = db_session.query(Publisher).first()
    art = Article(
        original_headline="Global Energy Summit Opens",
        normalized_headline="global energy summit opens",
        description="Delegates discuss grid modernization.",
        original_url="https://example.org/energy-summit",
        normalized_url="https://example.org/energy-summit",
        publisher_id=pub.id,
        country_code=pub.country_code,
        region_code=pub.region_code,
        category_slug="environment",
        published_at=datetime.now(timezone.utc),
        language="en",
        is_breaking=False,
        content_hash="energy-hash-1",
    )
    db_session.add(art)
    db_session.commit()

    resp = client.post(f"/api/ai/summarize/{art.id}")
    assert resp.status_code == 503
    assert resp.json()["detail"]["code"] == "missing_api_key"
    assert client.get(f"/api/news/{art.id}").status_code == 200


def test_gemini_caching_error_and_quota_enforcement(client, db_session):
    active_settings = Settings(
        DATABASE_URL="sqlite:///:memory:",
        GEMINI_API_KEY="fake-test-key",
        GEMINI_MODEL="gemini-3.5-flash-lite",
        GEMINI_ENABLED=True,
        GEMINI_MAX_REQUESTS_PER_MINUTE=10,
        GEMINI_DAILY_REQUEST_LIMIT=1,
    )
    client.app.state.ai_service = GeminiIntelligenceService(active_settings)

    pub = db_session.query(Publisher).first()
    art1 = Article(
        original_headline="Orbital Telescope Captures Exoplanet Spectrum",
        normalized_headline="orbital telescope captures exoplanet spectrum",
        description="Astronomers reported atmospheric water vapor signatures.",
        original_url="https://example.org/exoplanet-1",
        normalized_url="https://example.org/exoplanet-1",
        publisher_id=pub.id,
        country_code=pub.country_code,
        region_code=pub.region_code,
        category_slug="space",
        published_at=datetime.now(timezone.utc),
        language="en",
        is_breaking=False,
        content_hash="exo-1",
    )
    art2 = Article(
        original_headline="Second Space Mission Launches",
        normalized_headline="second space mission launches",
        description="A cargo mission departed for low Earth orbit.",
        original_url="https://example.org/exoplanet-2",
        normalized_url="https://example.org/exoplanet-2",
        publisher_id=pub.id,
        country_code=pub.country_code,
        region_code=pub.region_code,
        category_slug="space",
        published_at=datetime.now(timezone.utc),
        language="en",
        is_breaking=False,
        content_hash="exo-2",
    )
    db_session.add_all([art1, art2])
    db_session.commit()

    with patch.object(
        GeminiIntelligenceService,
        "_invoke_gemini_sync",
        return_value=("- Key Development: Water vapor detected (Source: NPR News).", 120, 45),
    ) as mock_call:
        r1 = client.post(f"/api/ai/summarize/{art1.id}")
        assert r1.status_code == 200
        assert r1.json()["cached"] is False
        assert mock_call.call_count == 1

        r2 = client.post(f"/api/ai/summarize/{art1.id}")
        assert r2.status_code == 200
        assert r2.json()["cached"] is True
        assert mock_call.call_count == 1

        r3 = client.post(f"/api/ai/summarize/{art2.id}")
        assert r3.status_code == 429
        assert r3.json()["detail"]["code"] == "local_daily_limit"

    usage = client.get("/api/ai/usage").json()
    assert usage["daily_used"] >= 1
    assert usage["cache_hits_today"] == 1


def test_gemini_429_api_error_handled_gracefully(client, db_session):
    active_settings = Settings(
        DATABASE_URL="sqlite:///:memory:",
        GEMINI_API_KEY="fake-test-key",
        GEMINI_MODEL="gemini-3.5-flash-lite",
        GEMINI_ENABLED=True,
        GEMINI_MAX_REQUESTS_PER_MINUTE=10,
        GEMINI_DAILY_REQUEST_LIMIT=10,
    )
    client.app.state.ai_service = GeminiIntelligenceService(active_settings)

    pub = db_session.query(Publisher).first()
    art = Article(
        original_headline="Trade Talks Resume",
        normalized_headline="trade talks resume",
        description="Ministers met to discuss tariffs.",
        original_url="https://example.org/trade-talks",
        normalized_url="https://example.org/trade-talks",
        publisher_id=pub.id,
        country_code=pub.country_code,
        region_code=pub.region_code,
        category_slug="finance",
        published_at=datetime.now(timezone.utc),
        language="en",
        is_breaking=False,
        content_hash="trade-1",
    )
    db_session.add(art)
    db_session.commit()

    api_err = genai_errors.APIError(429, {"error": {"message": "RESOURCE_EXHAUSTED"}})
    with patch.object(GeminiIntelligenceService, "_invoke_gemini_sync", side_effect=api_err):
        resp = client.post(f"/api/ai/summarize/{art.id}")
        assert resp.status_code == 429
        assert resp.json()["detail"]["code"] == "gemini_quota_exhausted"

    logged = db_session.query(APIUsageRecord).filter(APIUsageRecord.status == "quota_exhausted").count()
    assert logged >= 1
