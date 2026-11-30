import logging
from typing import Optional

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.config import Settings
from app.database import SessionLocal
from app.ingestion.pipeline import run_ingestion_cycle

logger = logging.getLogger(__name__)


class IngestionScheduler:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.scheduler: Optional[AsyncIOScheduler] = None

    async def _scheduled_job(self) -> None:
        logger.info("Starting scheduled news ingestion cycle.")
        db = SessionLocal()
        try:
            log = await run_ingestion_cycle(db, self.settings, trigger_type="scheduled")
            logger.info(
                "Scheduled ingestion finished: status=%s stored=%d skipped=%d failed_sources=%d",
                log.status,
                log.articles_stored,
                log.duplicates_skipped,
                log.sources_failed,
            )
        except Exception:
            logger.exception("Scheduled ingestion job encountered an unhandled error.")
        finally:
            db.close()

    def start(self) -> None:
        if not self.settings.scheduler_enabled:
            logger.info("Ingestion scheduler is disabled via configuration.")
            return
        self.scheduler = AsyncIOScheduler()
        self.scheduler.add_job(
            self._scheduled_job,
            trigger="interval",
            minutes=self.settings.ingestion_interval_minutes,
            id="worldwire_news_ingestion",
            replace_existing=True,
            max_instances=1,
        )
        self.scheduler.start()
        logger.info(
            "Ingestion scheduler started (interval=%d min).",
            self.settings.ingestion_interval_minutes,
        )

    def shutdown(self) -> None:
        if self.scheduler and self.scheduler.running:
            self.scheduler.shutdown(wait=False)
            logger.info("Ingestion scheduler stopped cleanly.")

    @property
    def is_running(self) -> bool:
        return bool(self.scheduler and self.scheduler.running)
