import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.ai.gemini_service import GeminiIntelligenceService
from app.config import Settings, get_settings
from app.database import SessionLocal, init_db
from app.ingestion.pipeline import run_ingestion_cycle
from app.routers import (
    ai,
    bookmarks,
    briefings,
    events,
    health,
    ingestion,
    news,
    search,
    sources,
    taxonomy,
)
from app.services.scheduler import IngestionScheduler
from app.services.seed import seed_reference_data
from app.utils.logging_config import setup_logging
from app.utils.security import RateLimitMiddleware

logger = logging.getLogger(__name__)


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    settings = custom_settings or get_settings()
    setup_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db()
        db = SessionLocal()
        try:
            seed_reference_data(db)
        finally:
            db.close()

        scheduler = IngestionScheduler(settings)
        app.state.scheduler = scheduler
        app.state.ai_service = GeminiIntelligenceService(settings)
        scheduler.start()

        if settings.ingestion_run_on_startup:
            async def _startup_ingest():
                sdb = SessionLocal()
                try:
                    await run_ingestion_cycle(sdb, settings, trigger_type="startup")
                except Exception:
                    logger.exception("Startup ingestion failed.")
                finally:
                    sdb.close()
            asyncio.create_task(_startup_ingest())

        yield
        scheduler.shutdown()

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="Global News Aggregation & Intelligence Platform Backend",
        lifespan=lifespan,
    )
    app.state.settings = settings

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Admin-Key", "Authorization"],
    )
    app.add_middleware(RateLimitMiddleware, max_requests_per_minute=settings.api_rate_limit_per_minute)

    app.include_router(health.router)
    app.include_router(news.router)
    app.include_router(taxonomy.router)
    app.include_router(sources.router)
    app.include_router(events.router)
    app.include_router(search.router)
    app.include_router(briefings.router)
    app.include_router(ingestion.router)
    app.include_router(bookmarks.router)
    app.include_router(ai.router)

    return app


app = create_app()
