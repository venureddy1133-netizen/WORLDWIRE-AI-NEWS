from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.analytics.intelligence import build_trending_intelligence, compute_event_volume_series
from app.database import get_db
from app.models.entities import Article, Event
from app.routers.news import get_bookmarked_id_set, serialize_article
from app.schemas.api import EventDetailOut, EventSummaryOut

router = APIRouter(prefix="/api", tags=["Events & Intelligence"])


@router.get("/events", response_model=List[EventSummaryOut])
def list_events(
    category: Optional[str] = None,
    min_publishers: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Event)
        .options(joinedload(Event.articles).joinedload(Article.publisher))
        .filter(Event.publisher_count >= min_publishers)
    )
    if category:
        query = query.filter(Event.primary_category_slug == category.lower())
    events = query.order_by(Event.last_updated_at.desc(), Event.publisher_count.desc()).limit(limit).all()

    return [
        EventSummaryOut(
            id=ev.id,
            title=ev.title,
            slug=ev.slug,
            primary_category_slug=ev.primary_category_slug,
            first_seen_at=ev.first_seen_at,
            last_updated_at=ev.last_updated_at,
            article_count=ev.article_count,
            publisher_count=ev.publisher_count,
            publishers=sorted({a.publisher.name for a in ev.articles if a.publisher}),
            countries=[c for c in ev.countries_csv.split(",") if c],
        )
        for ev in events
    ]


@router.get("/events/{event_id}", response_model=EventDetailOut)
def get_event_detail(event_id: int, db: Session = Depends(get_db)):
    event = (
        db.query(Event)
        .options(
            joinedload(Event.articles).joinedload(Article.publisher),
            joinedload(Event.articles).joinedload(Article.topics),
        )
        .filter(Event.id == event_id)
        .first()
    )
    if not event:
        raise HTTPException(status_code=404, detail="Event not found.")

    articles = sorted(event.articles, key=lambda a: a.published_at, reverse=True)
    bookmarked = get_bookmarked_id_set(db)

    return EventDetailOut(
        id=event.id,
        title=event.title,
        slug=event.slug,
        primary_category_slug=event.primary_category_slug,
        first_seen_at=event.first_seen_at,
        last_updated_at=event.last_updated_at,
        article_count=len(articles),
        publisher_count=len({a.publisher_id for a in articles}),
        publishers=sorted({a.publisher.name for a in articles if a.publisher}),
        countries=[c for c in event.countries_csv.split(",") if c],
        articles=[serialize_article(a, bookmarked) for a in articles],
        volume_over_time=compute_event_volume_series(articles),
    )


@router.get("/trending")
def get_trending(
    hours: int = Query(default=48, ge=1, le=720),
    limit: int = Query(default=15, ge=1, le=50),
    db: Session = Depends(get_db),
):
    return build_trending_intelligence(db, hours=hours, limit=limit)
