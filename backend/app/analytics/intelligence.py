from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.entities import Article, Category, Country, Event, Publisher, Region, Topic, article_topics


def build_trending_intelligence(db: Session, hours: int = 48, limit: int = 15) -> Dict[str, Any]:
    """Compute trending topics, regional/category distributions, and active events from stored data only."""
    since = datetime.now(timezone.utc) - timedelta(hours=hours)

    topic_rows = (
        db.query(Topic.name, Topic.slug, func.count(article_topics.c.article_id).label("cnt"))
        .join(article_topics, Topic.id == article_topics.c.topic_id)
        .join(Article, Article.id == article_topics.c.article_id)
        .filter(Article.published_at >= since)
        .group_by(Topic.id, Topic.name, Topic.slug)
        .order_by(func.count(article_topics.c.article_id).desc())
        .limit(limit)
        .all()
    )

    region_rows = (
        db.query(Region.code, Region.name, func.count(Article.id).label("cnt"))
        .outerjoin(Article, (Article.region_code == Region.code) & (Article.published_at >= since))
        .group_by(Region.code, Region.name)
        .order_by(func.count(Article.id).desc())
        .all()
    )

    category_rows = (
        db.query(Category.slug, Category.name, func.count(Article.id).label("cnt"))
        .outerjoin(Article, (Article.category_slug == Category.slug) & (Article.published_at >= since))
        .group_by(Category.slug, Category.name)
        .order_by(func.count(Article.id).desc())
        .all()
    )

    publisher_rows = (
        db.query(Publisher.id, Publisher.name, Publisher.country_code, func.count(Article.id).label("cnt"))
        .join(Article, Article.publisher_id == Publisher.id)
        .filter(Article.published_at >= since)
        .group_by(Publisher.id, Publisher.name, Publisher.country_code)
        .order_by(func.count(Article.id).desc())
        .limit(15)
        .all()
    )

    top_events = (
        db.query(Event)
        .filter(Event.last_updated_at >= since)
        .order_by(Event.publisher_count.desc(), Event.article_count.desc(), Event.last_updated_at.desc())
        .limit(10)
        .all()
    )

    total_recent_articles = db.query(func.count(Article.id)).filter(Article.published_at >= since).scalar() or 0
    total_all_articles = db.query(func.count(Article.id)).scalar() or 0

    return {
        "window_hours": hours,
        "total_recent_articles": total_recent_articles,
        "total_stored_articles": total_all_articles,
        "trending_topics": [
            {"name": r.name, "slug": r.slug, "article_count": r.cnt} for r in topic_rows
        ],
        "regional_distribution": [
            {"region_code": r.code, "region_name": r.name, "article_count": r.cnt} for r in region_rows
        ],
        "category_distribution": [
            {"category_slug": r.slug, "category_name": r.name, "article_count": r.cnt} for r in category_rows
        ],
        "publisher_coverage": [
            {
                "publisher_id": r.id,
                "publisher_name": r.name,
                "country_code": r.country_code,
                "article_count": r.cnt,
            }
            for r in publisher_rows
        ],
        "active_events": [
            {
                "id": ev.id,
                "title": ev.title,
                "article_count": ev.article_count,
                "publisher_count": ev.publisher_count,
                "countries": [c for c in ev.countries_csv.split(",") if c],
                "first_seen_at": ev.first_seen_at.isoformat(),
                "last_updated_at": ev.last_updated_at.isoformat(),
            }
            for ev in top_events
        ],
        "methodology_note": (
            "All counts reflect actual articles collected from configured feeds. "
            "Higher article volume indicates wider feed coverage, not objective truth or importance."
        ),
    }


def compute_event_volume_series(articles: List[Article]) -> List[Dict[str, Any]]:
    buckets: Dict[str, int] = {}
    for art in articles:
        dt = art.published_at if art.published_at.tzinfo else art.published_at.replace(tzinfo=timezone.utc)
        hour_key = dt.strftime("%Y-%m-%dT%H:00:00Z")
        buckets[hour_key] = buckets.get(hour_key, 0) + 1
    return [{"hour": k, "count": buckets[k]} for k in sorted(buckets.keys())]


def build_coverage_disclosure(db: Session) -> Dict[str, Any]:
    active_pubs = db.query(Publisher).filter(Publisher.is_active.is_(True)).all()
    languages = sorted({p.language for p in active_pubs})
    countries = sorted({p.country_code for p in active_pubs})
    regions = sorted({p.region_code for p in active_pubs})
    total_countries = db.query(func.count(Country.code)).scalar() or 0
    return {
        "active_sources_count": len(active_pubs),
        "supported_regions": regions,
        "supported_country_codes": countries,
        "supported_languages": languages,
        "directory_countries_count": total_countries,
        "disclosure": (
            "WORLDWIRE AI aggregates only configured public RSS/Atom feeds and optional GDELT public queries. "
            "Coverage is predominantly English-language across selected publishers and does not constitute complete worldwide reporting."
        ),
    }
