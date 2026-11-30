import math
from datetime import datetime
from typing import List, Optional, Set

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.entities import Article, Bookmark, Topic
from app.schemas.api import ArticleOut, PaginatedArticlesOut

router = APIRouter(prefix="/api/news", tags=["News"])


def serialize_article(article: Article, bookmarked_ids: Set[int]) -> ArticleOut:
    return ArticleOut(
        id=article.id,
        original_headline=article.original_headline,
        description=article.description,
        original_url=article.original_url,
        publisher_id=article.publisher_id,
        publisher_name=article.publisher.name if article.publisher else "Unknown",
        publisher_homepage=article.publisher.homepage_url if article.publisher else "",
        country_code=article.country_code,
        region_code=article.region_code,
        category_slug=article.category_slug,
        published_at=article.published_at,
        ingested_at=article.ingested_at,
        language=article.language,
        image_url=article.image_url,
        is_breaking=article.is_breaking,
        ai_summary=article.ai_summary,
        event_id=article.event_id,
        topics=[t.name for t in article.topics],
        is_bookmarked=article.id in bookmarked_ids,
    )


def get_bookmarked_id_set(db: Session) -> Set[int]:
    return {row[0] for row in db.query(Bookmark.article_id).all()}


def apply_article_filters(
    query,
    *,
    country: Optional[str] = None,
    region: Optional[str] = None,
    category: Optional[str] = None,
    publisher_id: Optional[int] = None,
    topic: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    breaking: Optional[bool] = None,
    sort: str = "newest",
):
    if country:
        query = query.filter(Article.country_code == country.upper())
    if region:
        query = query.filter(Article.region_code == region.lower())
    if category:
        if category.lower() == "breaking-news":
            query = query.filter(Article.is_breaking.is_(True))
        else:
            query = query.filter(Article.category_slug == category.lower())
    if publisher_id:
        query = query.filter(Article.publisher_id == publisher_id)
    if topic:
        query = query.join(Article.topics).filter(
            (Topic.slug == topic.lower()) | (Topic.name.ilike(f"%{topic}%"))
        )
    if date_from:
        query = query.filter(Article.published_at >= date_from)
    if date_to:
        query = query.filter(Article.published_at <= date_to)
    if breaking is not None:
        query = query.filter(Article.is_breaking.is_(breaking))

    if sort == "oldest":
        query = query.order_by(Article.published_at.asc(), Article.id.asc())
    else:
        query = query.order_by(Article.published_at.desc(), Article.id.desc())
    return query


@router.get("", response_model=PaginatedArticlesOut)
def list_news(
    country: Optional[str] = None,
    region: Optional[str] = None,
    category: Optional[str] = None,
    publisher_id: Optional[int] = None,
    topic: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    breaking: Optional[bool] = None,
    sort: str = Query(default="newest", pattern="^(newest|oldest)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(Article).options(joinedload(Article.publisher), joinedload(Article.topics))
    query = apply_article_filters(
        query,
        country=country,
        region=region,
        category=category,
        publisher_id=publisher_id,
        topic=topic,
        date_from=date_from,
        date_to=date_to,
        breaking=breaking,
        sort=sort,
    )
    total = query.distinct().count()
    items = query.distinct().offset((page - 1) * page_size).limit(page_size).all()
    bookmarked = get_bookmarked_id_set(db)
    total_pages = max(1, math.ceil(total / page_size)) if total else 0

    return PaginatedArticlesOut(
        items=[serialize_article(a, bookmarked) for a in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/breaking", response_model=List[ArticleOut])
def list_breaking_news(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    items = (
        db.query(Article)
        .options(joinedload(Article.publisher), joinedload(Article.topics))
        .filter(Article.is_breaking.is_(True))
        .order_by(Article.published_at.desc())
        .limit(limit)
        .all()
    )
    bookmarked = get_bookmarked_id_set(db)
    return [serialize_article(a, bookmarked) for a in items]


@router.get("/{article_id}", response_model=ArticleOut)
def get_article(article_id: int, db: Session = Depends(get_db)):
    article = (
        db.query(Article)
        .options(joinedload(Article.publisher), joinedload(Article.topics))
        .filter(Article.id == article_id)
        .first()
    )
    if not article:
        raise HTTPException(status_code=404, detail="Article not found.")
    bookmarked = get_bookmarked_id_set(db)
    return serialize_article(article, bookmarked)
