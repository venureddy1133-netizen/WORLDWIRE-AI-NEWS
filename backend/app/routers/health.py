import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.analytics.intelligence import build_coverage_disclosure
from app.config import get_settings
from app.database import get_db
from app.models.entities import Article, IngestionLog, UserPreference
from app.schemas.api import PreferenceUpdate

router = APIRouter(prefix="/api", tags=["Health & System"])


@router.get("/health")
def health_check(request: Request, db: Session = Depends(get_db)):
    settings = getattr(request.app.state, "settings", None) or get_settings()
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    last_log = (
        db.query(IngestionLog)
        .filter(IngestionLog.status.in_(["completed", "partial"]))
        .order_by(IngestionLog.finished_at.desc())
        .first()
    )
    total_articles = db.query(Article).count() if db_ok else 0
    scheduler = getattr(request.app.state, "scheduler", None)

    return {
        "status": "ok" if db_ok else "degraded",
        "service": settings.app_name,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "database": "connected" if db_ok else "error",
        "total_articles": total_articles,
        "scheduler_running": bool(scheduler and scheduler.is_running),
        "ingestion_interval_minutes": settings.ingestion_interval_minutes,
        "last_successful_ingestion": last_log.finished_at.isoformat() if last_log and last_log.finished_at else None,
        "ai": {
            "provider": "google-gemini",
            "model": settings.gemini_model,
            "enabled": settings.gemini_enabled,
            "configured": bool(settings.gemini_api_key.strip()),
            "ready": settings.gemini_ready,
        },
        "coverage": build_coverage_disclosure(db) if db_ok else {},
    }


@router.get("/preferences")
def get_preferences(db: Session = Depends(get_db)):
    rows = db.query(UserPreference).all()
    return {
        "preferences": {r.key: json.loads(r.value_json) for r in rows},
    }


@router.put("/preferences")
def update_preferences(payload: PreferenceUpdate, db: Session = Depends(get_db)):
    for key, val in payload.preferences.items():
        if len(key) > 64:
            continue
        existing = db.query(UserPreference).filter(UserPreference.key == key).first()
        encoded = json.dumps(val)
        if existing:
            existing.value_json = encoded
        else:
            db.add(UserPreference(key=key, value_json=encoded))
    db.commit()
    rows = db.query(UserPreference).all()
    return {"preferences": {r.key: json.loads(r.value_json) for r in rows}}
