from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    app_name: str = Field(default="WORLDWIRE AI", alias="APP_NAME")
    app_env: str = Field(default="development", alias="APP_ENV")
    app_host: str = Field(default="127.0.0.1", alias="APP_HOST")
    app_port: int = Field(default=8000, alias="APP_PORT")
    log_level: str = Field(default="INFO", alias="LOG_LEVEL")

    # Database
    database_url: str = Field(default="sqlite:///./worldwire.db", alias="DATABASE_URL")

    # Security
    admin_api_key: str = Field(default="change-me-local-admin-key", alias="ADMIN_API_KEY")
    cors_origins_raw: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173",
        alias="CORS_ORIGINS",
    )
    api_rate_limit_per_minute: int = Field(default=120, alias="API_RATE_LIMIT_PER_MINUTE")

    # Ingestion
    scheduler_enabled: bool = Field(default=True, alias="SCHEDULER_ENABLED")
    ingestion_interval_minutes: int = Field(default=20, ge=5, le=1440, alias="INGESTION_INTERVAL_MINUTES")
    ingestion_run_on_startup: bool = Field(default=False, alias="INGESTION_RUN_ON_STARTUP")
    ingestion_timeout_seconds: float = Field(default=15.0, ge=3.0, le=60.0, alias="INGESTION_TIMEOUT_SECONDS")
    ingestion_max_retries: int = Field(default=2, ge=0, le=5, alias="INGESTION_MAX_RETRIES")
    ingestion_max_items_per_source: int = Field(default=25, ge=1, le=100, alias="INGESTION_MAX_ITEMS_PER_SOURCE")
    gdelt_enabled: bool = Field(default=True, alias="GDELT_ENABLED")
    user_agent: str = Field(
        default="WorldWireAI/1.0 (+local-news-aggregator; respects robots.txt and feed terms)",
        alias="USER_AGENT",
    )

    # Gemini Flash-Lite (Backend only, optional)
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-3.5-flash-lite", alias="GEMINI_MODEL")
    gemini_enabled: bool = Field(default=True, alias="GEMINI_ENABLED")
    gemini_max_requests_per_minute: int = Field(default=10, ge=1, le=1000, alias="GEMINI_MAX_REQUESTS_PER_MINUTE")
    gemini_daily_request_limit: int = Field(default=200, ge=1, le=100000, alias="GEMINI_DAILY_REQUEST_LIMIT")
    gemini_max_output_tokens: int = Field(default=1024, ge=64, le=8192, alias="GEMINI_MAX_OUTPUT_TOKENS")

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.cors_origins_raw.split(",") if o.strip()]

    @property
    def gemini_ready(self) -> bool:
        return bool(self.gemini_enabled and self.gemini_api_key.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
