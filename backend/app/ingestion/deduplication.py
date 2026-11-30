import math
from collections import Counter
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher
from typing import Optional, Set, Tuple

from sqlalchemy.orm import Session

from app.models.entities import Article, Event
from app.utils.text import slugify, tokenize_significant


def _char_ngrams(text: str, n: int = 3) -> Counter:
    compact = " ".join(text.lower().split())
    if len(compact) < n:
        return Counter([compact]) if compact else Counter()
    return Counter(compact[i : i + n] for i in range(len(compact) - n + 1))


def cosine_similarity(c1: Counter, c2: Counter) -> float:
    if not c1 or not c2:
        return 0.0
    common = set(c1.keys()) & set(c2.keys())
    dot = sum(c1[k] * c2[k] for k in common)
    norm1 = math.sqrt(sum(v * v for v in c1.values()))
    norm2 = math.sqrt(sum(v * v for v in c2.values()))
    if norm1 == 0.0 or norm2 == 0.0:
        return 0.0
    return dot / (norm1 * norm2)


def compute_article_similarity(
    headline_a: str,
    tokens_a: Set[str],
    headline_b: str,
    tokens_b: Set[str],
) -> Tuple[float, float, int]:
    """Return (combined_score, headline_ratio, shared_significant_tokens)."""
    headline_ratio = SequenceMatcher(None, headline_a, headline_b).ratio()
    shared = tokens_a & tokens_b
    union = tokens_a | tokens_b
    jaccard = (len(shared) / len(union)) if union else 0.0
    char_sim = cosine_similarity(_char_ngrams(headline_a), _char_ngrams(headline_b))
    combined = (0.45 * headline_ratio) + (0.35 * jaccard) + (0.20 * char_sim)
    return combined, headline_ratio, len(shared)


def check_duplicate_and_match_event(
    db: Session,
    *,
    normalized_url: str,
    content_hash: str,
    normalized_headline: str,
    description: str,
    publisher_id: int,
    published_at: datetime,
) -> Tuple[bool, Optional[Event]]:
    """Detect duplicates while preserving multi-publisher coverage of the same event."""
    if db.query(Article.id).filter(Article.normalized_url == normalized_url).first():
        return True, None

    if (
        db.query(Article.id)
        .filter(Article.content_hash == content_hash, Article.publisher_id == publisher_id)
        .first()
    ):
        return True, None

    window_start = published_at - timedelta(hours=72)
    recent_articles = (
        db.query(Article)
        .filter(Article.published_at >= window_start)
        .order_by(Article.published_at.desc())
        .limit(250)
        .all()
    )

    candidate_tokens = set(tokenize_significant(f"{normalized_headline} {description}"))
    best_cross_score = 0.0
    best_cross_article: Optional[Article] = None

    for existing in recent_articles:
        existing_tokens = (
            set(existing.token_fingerprint.split())
            if existing.token_fingerprint
            else set(tokenize_significant(f"{existing.normalized_headline} {existing.description or ''}"))
        )
        combined, h_ratio, shared_count = compute_article_similarity(
            normalized_headline,
            candidate_tokens,
            existing.normalized_headline,
            existing_tokens,
        )

        if existing.publisher_id == publisher_id and (h_ratio >= 0.86 or combined >= 0.80):
            return True, None

        if (
            existing.publisher_id != publisher_id
            and shared_count >= 2
            and (combined >= 0.48 or (h_ratio >= 0.62 and shared_count >= 3))
            and combined > best_cross_score
        ):
            best_cross_score = combined
            best_cross_article = existing

    if best_cross_article is None:
        return False, None

    if best_cross_article.event_id:
        event = db.get(Event, best_cross_article.event_id)
        if event:
            return False, event

    event_slug = f"{slugify(best_cross_article.original_headline, 90)}-{best_cross_article.id}"
    event = Event(
        title=best_cross_article.original_headline[:300],
        slug=event_slug,
        primary_category_slug=best_cross_article.category_slug,
        first_seen_at=min(
            best_cross_article.published_at if best_cross_article.published_at.tzinfo else best_cross_article.published_at.replace(tzinfo=timezone.utc),
            published_at if published_at.tzinfo else published_at.replace(tzinfo=timezone.utc),
        ),
        last_updated_at=max(
            best_cross_article.published_at if best_cross_article.published_at.tzinfo else best_cross_article.published_at.replace(tzinfo=timezone.utc),
            published_at if published_at.tzinfo else published_at.replace(tzinfo=timezone.utc),
        ),
        article_count=1,
        publisher_count=1,
        countries_csv=best_cross_article.country_code,
        signature_tokens=" ".join(sorted(list(candidate_tokens))[:25]),
    )
    db.add(event)
    db.flush()
    best_cross_article.event_id = event.id
    return False, event


def refresh_event_stats(db: Session, event: Event) -> None:
    articles = db.query(Article).filter(Article.event_id == event.id).all()
    if not articles:
        return
    event.article_count = len(articles)
    event.publisher_count = len({a.publisher_id for a in articles})
    countries = sorted({a.country_code for a in articles if a.country_code})
    event.countries_csv = ",".join(countries)
    pub_dates = [
        a.published_at if a.published_at.tzinfo else a.published_at.replace(tzinfo=timezone.utc)
        for a in articles
    ]
    event.first_seen_at = min(pub_dates)
    event.last_updated_at = max(pub_dates)
