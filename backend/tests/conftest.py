import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.ai.gemini_service import GeminiIntelligenceService
from app.config import Settings
from app.database import Base, get_db
from app.main import create_app
from app.services.seed import seed_reference_data


@pytest.fixture()
def test_settings() -> Settings:
    return Settings(
        DATABASE_URL="sqlite:///:memory:",
        ADMIN_API_KEY="test-admin-secret",
        SCHEDULER_ENABLED=False,
        INGESTION_RUN_ON_STARTUP=False,
        GEMINI_API_KEY="",
        GEMINI_MODEL="gemini-3.5-flash-lite",
        GEMINI_ENABLED=True,
        GEMINI_MAX_REQUESTS_PER_MINUTE=5,
        GEMINI_DAILY_REQUEST_LIMIT=2,
        API_RATE_LIMIT_PER_MINUTE=1000,
    )


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = TestingSessionLocal()
    seed_reference_data(db)
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(db_session, test_settings):
    app = create_app(custom_settings=test_settings)

    def _override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as tc:
        tc.app.state.ai_service = GeminiIntelligenceService(test_settings)
        yield tc
