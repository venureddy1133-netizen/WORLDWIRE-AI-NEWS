from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app.database import get_db
from app.ingestion.pipeline import run_ingestion_cycle
from app.models.entities import IngestionLog, SourceHealth
from app.schemas.api import IngestionLogOut, IngestionRunRequest
from app.utils.security import require_admin_key

router = APIRouter(prefix="/api/ingestion", tags=["Ingestion"])


@router.post("/run", response_model=IngestionLogOut, dependencies=[Depends(require_admin_key)])
async def trigger_ingestion(
    payload: IngestionRunRequest = IngestionRunRequest(),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    log = await run_ingestion_cycle(
        db,
        settings,
        trigger_type="manual",
        source_ids=payload.source_ids,
    )
    return IngestionLogOut.model_validate(log)


@router.get("/status")
def get_ingestion_status(db: Session = Depends(get_db)):
    settings = get_settings()
    recent_logs = (
        db.query(IngestionLog)
        .order_by(IngestionLog.started_at.desc())
        .limit(10)
        .all()
    )
    last_success = (
        db.query(IngestionLog)
        .filter(IngestionLog.status.in_(["completed", "partial"]))
        .order_by(IngestionLog.finished_at.desc())
        .first()
    )
    health_rows = (
        db.query(SourceHealth)
        .options(joinedload(SourceHealth.publisher))
        .all()
    )

    summary = {"healthy": 0, "degraded": 0, "failing": 0, "unknown": 0}
    failed_sources = []
    for h in health_rows:
        summary[h.status] = summary.get(h.status, 0) + 1
        if h.status in {"degraded", "failing"} and h.publisher:
            failed_sources.append(
                {
                    "publisher_id": h.publisher_id,
                    "publisher_name": h.publisher.name,
                    "status": h.status,
                    "consecutive_failures": h.consecutive_failures,
                    "last_status_code": h.last_status_code,
                    "last_error": h.last_error,
                    "last_attempt_at": h.last_attempt_at.isoformat() if h.last_attempt_at else None,
                }
            )

    return {
        "scheduler_enabled": settings.scheduler_enabled,
        "ingestion_interval_minutes": settings.ingestion_interval_minutes,
        "coverage_mode": "Scheduled RSS/Atom/GDELT polling (near-real-time, not instantaneous wire feeds).",
        "last_successful_ingestion": last_success.finished_at.isoformat() if last_success and last_success.finished_at else None,
        "source_health_summary": summary,
        "degraded_or_failing_sources": failed_sources,
        "recent_runs": [IngestionLogOut.model_validate(l).model_dump() for l in recent_logs],
    }
