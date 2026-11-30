import json

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.ai.gemini_service import AIServiceError, GeminiIntelligenceService
from app.database import get_db
from app.models.entities import AISummary, Article, Event
from app.schemas.api import AIResultOut, TopicExplainRequest, TranslateRequest

router = APIRouter(prefix="/api/ai", tags=["AI Intelligence"])


def _to_out(summary: AISummary, cached: bool) -> AIResultOut:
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


@router.get("/usage")
def get_ai_usage(request: Request, db: Session = Depends(get_db)):
    ai_service: GeminiIntelligenceService = request.app.state.ai_service
    return ai_service.get_usage_report(db)


@router.post("/summarize/{article_id}", response_model=AIResultOut)
async def summarize_article(article_id: int, request: Request, db: Session = Depends(get_db)):
    article = (
        db.query(Article)
        .options(joinedload(Article.publisher))
        .filter(Article.id == article_id)
        .first()
    )
    if not article:
        raise HTTPException(status_code=404, detail="Article not found.")

    ai_service: GeminiIntelligenceService = request.app.state.ai_service
    try:
        summary, cached = await ai_service.summarize_article(db, article)
        return _to_out(summary, cached)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"message": exc.message, "code": exc.error_code}) from exc


@router.post("/translate/{article_id}", response_model=AIResultOut)
async def translate_article(
    article_id: int,
    payload: TranslateRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    article = (
        db.query(Article)
        .options(joinedload(Article.publisher))
        .filter(Article.id == article_id)
        .first()
    )
    if not article:
        raise HTTPException(status_code=404, detail="Article not found.")

    ai_service: GeminiIntelligenceService = request.app.state.ai_service
    try:
        summary, cached = await ai_service.translate_article(db, article, payload.target_language)
        return _to_out(summary, cached)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"message": exc.message, "code": exc.error_code}) from exc


@router.post("/compare-event/{event_id}", response_model=AIResultOut)
async def compare_event(event_id: int, request: Request, db: Session = Depends(get_db)):
    event = (
        db.query(Event)
        .options(joinedload(Event.articles).joinedload(Article.publisher))
        .filter(Event.id == event_id)
        .first()
    )
    if not event or not event.articles:
        raise HTTPException(status_code=404, detail="Event not found or has no articles.")

    ai_service: GeminiIntelligenceService = request.app.state.ai_service
    try:
        summary, cached = await ai_service.compare_event(db, event, event.articles)
        return _to_out(summary, cached)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"message": exc.message, "code": exc.error_code}) from exc


@router.post("/explain-topic", response_model=AIResultOut)
async def explain_topic(payload: TopicExplainRequest, request: Request, db: Session = Depends(get_db)):
    like = f"%{payload.topic.strip()}%"
    articles = (
        db.query(Article)
        .options(joinedload(Article.publisher))
        .filter(or_(Article.original_headline.ilike(like), Article.description.ilike(like)))
        .order_by(Article.published_at.desc())
        .limit(12)
        .all()
    )
    if not articles:
        raise HTTPException(status_code=404, detail="No collected articles found matching this topic.")

    ai_service: GeminiIntelligenceService = request.app.state.ai_service
    try:
        summary, cached = await ai_service.explain_topic(db, payload.topic.strip(), articles)
        return _to_out(summary, cached)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"message": exc.message, "code": exc.error_code}) from exc
