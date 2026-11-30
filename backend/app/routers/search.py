import math
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.entities import Article
from app.routers.news import apply_article_filters, get_bookmarked_id_set, serialize_article
from app.schemas.api import PaginatedArticlesOut

router = APIRouter(prefix="/api/search", tags=["Search"])


@router.get("", response_model=PaginatedArticlesOut)
def search_articles(
    q: str = Query(default="", max_length=200),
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
    term = q.strip()
    if term:
        like_pattern = f"%{term}%"
        query = query.filter(
            or_(
                Article.original_headline.ilike(like_pattern),
                Article.description.ilike(like_pattern),
            )
        )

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
