import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.ai.gemini_service import AIServiceError, GeminiIntelligenceService
from app.database import get_db
from app.models.entities import AISummary, Article, Event
from app.schemas.api import AIResultOut, BriefingGenerateRequest

router = APIRouter(prefix="/api/briefings", tags=["Briefings"])


def _to_ai_result(summary: AISummary, cached: bool) -> AIResultOut:
    return AIResultOut(
        id=summary.id,
        task_type=summary.task_type,
        scope_key=summary.scope_key,
        model_id=summary.model_id,
        cached=cached,
        output_text=summary.output_text,
        source_attributions=json.loads(summary.source_attributions_json or "[]"),
        created_at=summary.created_at,
    )


@router.get("", response_model=List[AIResultOut])
def list_briefings(
    limit: int = Query(default=20, ge=1, le=50),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AISummary)
        .filter(AISummary.task_type.in_(["briefing", "comparison", "topic_explanation"]))
        .order_by(AISummary.created_at.desc())
        .limit(limit)
        .all()
    )
    return [_to_ai_result(r, cached=True) for r in rows]


@router.post("/generate", response_model=AIResultOut)
async def generate_briefing(
    payload: BriefingGenerateRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    ai_service: GeminiIntelligenceService = request.app.state.ai_service

    if payload.scope == "event_comparison":
        if not payload.event_id:
            raise HTTPException(status_code=400, detail="event_id is required for event_comparison scope.")
        event = (
            db.query(Event)
            .options(joinedload(Event.articles).joinedload(Article.publisher))
            .filter(Event.id == payload.event_id)
            .first()
        )
        if not event or not event.articles:
            raise HTTPException(status_code=404, detail="Event with collected articles not found.")
        try:
            summary, cached = await ai_service.compare_event(db, event, event.articles)
            return _to_ai_result(summary, cached)
        except AIServiceError as exc:
            raise HTTPException(status_code=exc.status_code, detail={"message": exc.message, "code": exc.error_code}) from exc

    query = db.query(Article).options(joinedload(Article.publisher))
    scope_parts = [payload.scope]

    if payload.scope == "regional":
        if not payload.region_code:
            raise HTTPException(status_code=400, detail="region_code is required for regional briefing.")
        query = query.filter(Article.region_code == payload.region_code.lower())
        scope_parts.append(payload.region_code.lower())
    elif payload.scope == "country":
        if not payload.country_code:
            raise HTTPException(status_code=400, detail="country_code is required for country briefing.")
        query = query.filter(Article.country_code == payload.country_code.upper())
        scope_parts.append(payload.country_code.upper())
    elif payload.scope == "category":
        if not payload.category_slug:
            raise HTTPException(status_code=400, detail="category_slug is required for category briefing.")
        if payload.category_slug.lower() == "breaking-news":
            query = query.filter(Article.is_breaking.is_(True))
        else:
            query = query.filter(Article.category_slug == payload.category_slug.lower())
        scope_parts.append(payload.category_slug.lower())
    elif payload.scope == "topic":
        if not payload.topic:
            raise HTTPException(status_code=400, detail="topic is required for topic scope.")
        like = f"%{payload.topic.strip()}%"
        query = query.filter(or_(Article.original_headline.ilike(like), Article.description.ilike(like)))
        scope_parts.append(payload.topic.strip().lower())

    if payload.date_from:
        query = query.filter(Article.published_at >= payload.date_from)
        scope_parts.append(payload.date_from.date().isoformat())
    if payload.date_to:
        query = query.filter(Article.published_at <= payload.date_to)
        scope_parts.append(payload.date_to.date().isoformat())

    articles = query.order_by(Article.published_at.desc()).limit(payload.max_articles).all()
    if not articles:
        raise HTTPException(
            status_code=404,
            detail="No collected articles match the requested briefing scope. Run ingestion or widen filters.",
        )

    try:
        if payload.scope == "topic":
            summary, cached = await ai_service.explain_topic(db, payload.topic or "", articles)
        else:
            scope_key = ":".join(scope_parts)
            summary, cached = await ai_service.generate_briefing(
                db,
                scope_label=" / ".join(scope_parts),
                scope_key=scope_key,
                articles=articles,
            )
        return _to_ai_result(summary, cached)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"message": exc.message, "code": exc.error_code}) from exc
