from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.entities import Article, Bookmark
from app.routers.news import serialize_article
from app.schemas.api import BookmarkCreate, BookmarkOut

router = APIRouter(prefix="/api/bookmarks", tags=["Bookmarks"])


@router.get("", response_model=List[BookmarkOut])
def list_bookmarks(db: Session = Depends(get_db)):
    rows = (
        db.query(Bookmark)
        .options(
            joinedload(Bookmark.article).joinedload(Article.publisher),
            joinedload(Bookmark.article).joinedload(Article.topics),
        )
        .order_by(Bookmark.created_at.desc())
        .all()
    )
    ids = {b.article_id for b in rows}
    return [
        BookmarkOut(
            id=b.id,
            article_id=b.article_id,
            notes=b.notes,
            created_at=b.created_at,
            article=serialize_article(b.article, ids),
        )
        for b in rows
        if b.article
    ]


@router.post("", response_model=BookmarkOut, status_code=status.HTTP_201_CREATED)
def add_bookmark(payload: BookmarkCreate, db: Session = Depends(get_db)):
    article = (
        db.query(Article)
        .options(joinedload(Article.publisher), joinedload(Article.topics))
        .filter(Article.id == payload.article_id)
        .first()
    )
    if not article:
        raise HTTPException(status_code=404, detail="Article not found.")

    existing = db.query(Bookmark).filter(Bookmark.article_id == payload.article_id).first()
    if existing:
        existing.notes = payload.notes if payload.notes is not None else existing.notes
        db.commit()
        db.refresh(existing)
        return BookmarkOut(
            id=existing.id,
            article_id=existing.article_id,
            notes=existing.notes,
            created_at=existing.created_at,
            article=serialize_article(article, {article.id}),
        )

    bm = Bookmark(article_id=payload.article_id, notes=payload.notes)
    db.add(bm)
    db.commit()
    db.refresh(bm)
    return BookmarkOut(
        id=bm.id,
        article_id=bm.article_id,
        notes=bm.notes,
        created_at=bm.created_at,
        article=serialize_article(article, {article.id}),
    )


@router.delete("/{article_id}")
def remove_bookmark(article_id: int, db: Session = Depends(get_db)):
    bm = db.query(Bookmark).filter(Bookmark.article_id == article_id).first()
    if not bm:
        raise HTTPException(status_code=404, detail="Bookmark not found.")
    db.delete(bm)
    db.commit()
    return {"deleted": True, "article_id": article_id}
