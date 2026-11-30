import logging
from datetime import datetime, timezone
from typing import List, Optional

import httpx
from sqlalchemy.orm import Session

from app.config import Settings
from app.ingestion.deduplication import check_duplicate_and_match_event, refresh_event_stats
from app.ingestion.fetcher import fetch_source_items
from app.models.entities import Article, IngestionLog, Publisher, SourceHealth, Topic
from app.utils.text import (
    compute_content_hash,
    extract_topics,
    infer_category,
    is_breaking_candidate,
    normalize_text,
    normalize_url,
    tokenize_significant,
)

logger = logging.getLogger(__name__)


def _get_or_create_topic(db: Session, name: str, slug: str) -> Topic:
    topic = db.query(Topic).filter(Topic.slug == slug).first()
    if topic:
        return topic
    topic = Topic(name=name[:80], slug=slug[:80])
    db.add(topic)
    db.flush()
    return topic


def _get_or_create_health(db: Session, publisher_id: int) -> SourceHealth:
    health = db.query(SourceHealth).filter(SourceHealth.publisher_id == publisher_id).first()
    if health:
        return health
    health = SourceHealth(publisher_id=publisher_id, status="unknown")
    db.add(health)
    db.flush()
    return health


async def run_ingestion_cycle(
    db: Session,
    settings: Settings,
    trigger_type: str = "manual",
    source_ids: Optional[List[int]] = None,
    http_client: Optional[httpx.AsyncClient] = None,
) -> IngestionLog:
    """Execute one full ingestion cycle across active configured sources."""
    log = IngestionLog(
        trigger_type=trigger_type,
        started_at=datetime.now(timezone.utc),
        status="running",
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    query = db.query(Publisher).filter(Publisher.is_active.is_(True))
    if source_ids:
        query = query.filter(Publisher.id.in_(source_ids))
    publishers = query.order_by(Publisher.id.asc()).all()

    if not settings.gdelt_enabled:
        publishers = [p for p in publishers if p.feed_type != "gdelt"]

    errors: List[str] = []
    now_utc = datetime.now(timezone.utc)

    for pub in publishers:
        log.sources_attempted += 1
        health = _get_or_create_health(db, pub.id)
        health.last_attempt_at = datetime.now(timezone.utc)

        try:
            raw_items, status_code, latency_ms = await fetch_source_items(pub, settings, client=http_client)
            log.sources_succeeded += 1
            log.articles_fetched += len(raw_items)

            stored_for_pub = 0
            for item in raw_items:
                norm_url = normalize_url(item.url)
                norm_headline = normalize_text(item.headline)
                c_hash = compute_content_hash(item.headline, item.description)
                pub_at = item.published_at if item.published_at.tzinfo else item.published_at.replace(tzinfo=timezone.utc)

                is_dup, matched_event = check_duplicate_and_match_event(
                    db,
                    normalized_url=norm_url,
                    content_hash=c_hash,
                    normalized_headline=norm_headline,
                    description=item.description,
                    publisher_id=pub.id,
                    published_at=pub_at,
                )
                if is_dup:
                    log.duplicates_skipped += 1
                    continue

                age_hours = max(0.0, (now_utc - pub_at).total_seconds() / 3600.0)
                category_slug = infer_category(item.headline, item.description, fallback=pub.default_category_slug)
                breaking = is_breaking_candidate(item.headline, item.description, age_hours)
                tokens = tokenize_significant(f"{norm_headline} {item.description}")

                article = Article(
                    original_headline=item.headline,
                    normalized_headline=norm_headline,
                    description=item.description,
                    original_url=item.url,
                    normalized_url=norm_url,
                    publisher_id=pub.id,
                    country_code=pub.country_code,
                    region_code=pub.region_code,
                    category_slug=category_slug,
                    published_at=pub_at,
                    ingested_at=datetime.now(timezone.utc),
                    language=item.language or pub.language,
                    image_url=item.image_url,
                    is_breaking=breaking,
                    content_hash=c_hash,
                    token_fingerprint=" ".join(sorted(set(tokens))[:40]),
                    event_id=matched_event.id if matched_event else None,
                )
                db.add(article)
                db.flush()

                for topic_name, topic_slug in extract_topics(item.headline, item.description):
                    topic_obj = _get_or_create_topic(db, topic_name, topic_slug)
                    article.topics.append(topic_obj)

                if matched_event:
                    refresh_event_stats(db, matched_event)

                stored_for_pub += 1
                log.articles_stored += 1

            health.status = "healthy"
            health.last_success_at = datetime.now(timezone.utc)
            health.consecutive_failures = 0
            health.last_status_code = status_code
            health.last_error = None
            health.total_articles_ingested += stored_for_pub
            health.avg_latency_ms = (
                round(latency_ms, 1)
                if health.avg_latency_ms is None
                else round((health.avg_latency_ms * 0.7) + (latency_ms * 0.3), 1)
            )
            db.commit()

        except Exception as exc:
            db.rollback()
            log = db.get(IngestionLog, log.id) or log
            health = _get_or_create_health(db, pub.id)
            log.sources_failed += 1
            health.last_attempt_at = datetime.now(timezone.utc)
            health.consecutive_failures += 1
            health.status = "failing" if health.consecutive_failures >= 3 else "degraded"
            if isinstance(exc, httpx.HTTPStatusError):
                health.last_status_code = exc.response.status_code
            health.last_error = str(exc)[:500]
            errors.append(f"{pub.slug}: {exc}")
            logger.warning("Source ingestion failed for %s: %s", pub.slug, exc)
            db.commit()

    log.finished_at = datetime.now(timezone.utc)
    if log.sources_attempted == 0:
        log.status = "completed"
    elif log.sources_succeeded == 0 and log.sources_failed > 0:
        log.status = "failed"
    elif log.sources_failed > 0:
        log.status = "partial"
    else:
        log.status = "completed"
    log.error_summary = "; ".join(errors)[:2000] if errors else None
    db.commit()
    db.refresh(log)
    return log
