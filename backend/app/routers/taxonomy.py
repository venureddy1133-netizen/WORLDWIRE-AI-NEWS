from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.entities import Article, Category, Country, Event, Publisher, Region, Topic, article_topics
from app.routers.news import get_bookmarked_id_set, serialize_article
from app.schemas.api import CategoryOut, CountryDetailOut, CountryOut, EventSummaryOut, PublisherOut, RegionOut

router = APIRouter(prefix="/api", tags=["Taxonomy"])


@router.get("/regions", response_model=List[RegionOut])
def list_regions(db: Session = Depends(get_db)):
    rows = (
        db.query(Region, func.count(Article.id).label("cnt"))
        .outerjoin(Article, Article.region_code == Region.code)
        .group_by(Region.code)
        .order_by(Region.name.asc())
        .all()
    )
    return [
        RegionOut(code=r.code, name=r.name, description=r.description, article_count=cnt)
        for r, cnt in rows
    ]


@router.get("/countries", response_model=List[CountryOut])
def list_countries(
    region: Optional[str] = None,
    q: Optional[str] = None,
    with_articles_only: bool = False,
    db: Session = Depends(get_db),
):
    article_counts = dict(
        db.query(Article.country_code, func.count(Article.id)).group_by(Article.country_code).all()
    )
    pub_counts = dict(
        db.query(Publisher.country_code, func.count(Publisher.id))
        .filter(Publisher.is_active.is_(True))
        .group_by(Publisher.country_code)
        .all()
    )

    query = db.query(Country)
    if region:
        query = query.filter(Country.region_code == region.lower())
    if q:
        query = query.filter((Country.name.ilike(f"%{q}%")) | (Country.code.ilike(f"%{q}%")))

    results: List[CountryOut] = []
    for c in query.order_by(Country.name.asc()).all():
        a_cnt = article_counts.get(c.code, 0)
        if with_articles_only and a_cnt == 0:
            continue
        results.append(
            CountryOut(
                code=c.code,
                name=c.name,
                region_code=c.region_code,
                latitude=c.latitude,
                longitude=c.longitude,
                supported_by_default=c.supported_by_default,
                article_count=a_cnt,
                publisher_count=pub_counts.get(c.code, 0),
            )
        )
    return results


@router.get("/countries/{country_code}", response_model=CountryDetailOut)
def get_country_detail(
    country_code: str,
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    code = country_code.upper()
    country = db.get(Country, code)
    if not country:
        raise HTTPException(status_code=404, detail="Country not found.")

    publishers = (
        db.query(Publisher)
        .options(joinedload(Publisher.health))
        .filter(Publisher.country_code == code)
        .order_by(Publisher.name.asc())
        .all()
    )
    headlines = (
        db.query(Article)
        .options(joinedload(Article.publisher), joinedload(Article.topics))
        .filter(Article.country_code == code)
        .order_by(Article.published_at.desc())
        .limit(limit)
        .all()
    )
    cat_rows = (
        db.query(Article.category_slug, func.count(Article.id).label("cnt"))
        .filter(Article.country_code == code)
        .group_by(Article.category_slug)
        .order_by(func.count(Article.id).desc())
        .all()
    )
    topic_rows = (
        db.query(Topic.name, Topic.slug, func.count(article_topics.c.article_id).label("cnt"))
        .join(article_topics, Topic.id == article_topics.c.topic_id)
        .join(Article, Article.id == article_topics.c.article_id)
        .filter(Article.country_code == code)
        .group_by(Topic.id, Topic.name, Topic.slug)
        .order_by(func.count(article_topics.c.article_id).desc())
        .limit(12)
        .all()
    )
    event_ids = [
        r[0]
        for r in db.query(Article.event_id)
        .filter(Article.country_code == code, Article.event_id.isnot(None))
        .distinct()
        .all()
    ]
    events = (
        db.query(Event)
        .options(joinedload(Event.articles).joinedload(Article.publisher))
        .filter(Event.id.in_(event_ids))
        .order_by(Event.last_updated_at.desc())
        .limit(10)
        .all()
        if event_ids
        else []
    )

    bookmarked = get_bookmarked_id_set(db)
    total_articles = db.query(func.count(Article.id)).filter(Article.country_code == code).scalar() or 0

    return CountryDetailOut(
        country=CountryOut(
            code=country.code,
            name=country.name,
            region_code=country.region_code,
            latitude=country.latitude,
            longitude=country.longitude,
            supported_by_default=country.supported_by_default,
            article_count=total_articles,
            publisher_count=len([p for p in publishers if p.is_active]),
        ),
        publishers=[PublisherOut.model_validate(p) for p in publishers],
        categories=[{"slug": r.category_slug, "article_count": r.cnt} for r in cat_rows],
        topics=[{"name": r.name, "slug": r.slug, "article_count": r.cnt} for r in topic_rows],
        recent_events=[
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
        ],
        headlines=[serialize_article(a, bookmarked) for a in headlines],
    )


@router.get("/categories", response_model=List[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    counts = dict(
        db.query(Article.category_slug, func.count(Article.id)).group_by(Article.category_slug).all()
    )
    breaking_count = db.query(func.count(Article.id)).filter(Article.is_breaking.is_(True)).scalar() or 0
    categories = db.query(Category).order_by(Category.name.asc()).all()
    return [
        CategoryOut(
            slug=cat.slug,
            name=cat.name,
            description=cat.description,
            article_count=breaking_count if cat.slug == "breaking-news" else counts.get(cat.slug, 0),
        )
        for cat in categories
    ]
