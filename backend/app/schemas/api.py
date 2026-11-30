from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class RegionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    code: str
    name: str
    description: Optional[str] = None
    article_count: int = 0


class CountryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    code: str
    name: str
    region_code: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    supported_by_default: bool = False
    article_count: int = 0
    publisher_count: int = 0


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    slug: str
    name: str
    description: Optional[str] = None
    article_count: int = 0


class SourceHealthOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    status: str = "unknown"
    last_attempt_at: Optional[datetime] = None
    last_success_at: Optional[datetime] = None
    consecutive_failures: int = 0
    last_status_code: Optional[int] = None
    last_error: Optional[str] = None
    avg_latency_ms: Optional[float] = None
    total_articles_ingested: int = 0


class PublisherOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    slug: str
    homepage_url: str
    feed_url: str
    feed_type: str
    country_code: str
    region_code: str
    default_category_slug: str
    language: str
    is_active: bool
    rate_limit_seconds: int
    attribution_note: Optional[str] = None
    health: Optional[SourceHealthOut] = None


class SourceCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=140)
    homepage_url: str = Field(..., max_length=512)
    feed_url: str = Field(..., max_length=1024)
    feed_type: str = Field(default="rss", pattern="^(rss|atom|gdelt|api)$")
    country_code: str = Field(..., min_length=2, max_length=8)
    region_code: str = Field(..., min_length=2, max_length=32)
    default_category_slug: str = Field(default="world", max_length=48)
    language: str = Field(default="en", max_length=16)
    is_active: bool = True
    rate_limit_seconds: int = Field(default=60, ge=10, le=3600)
    attribution_note: Optional[str] = Field(default=None, max_length=255)


class SourceUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=140)
    homepage_url: Optional[str] = Field(default=None, max_length=512)
    feed_url: Optional[str] = Field(default=None, max_length=1024)
    feed_type: Optional[str] = Field(default=None, pattern="^(rss|atom|gdelt|api)$")
    country_code: Optional[str] = Field(default=None, min_length=2, max_length=8)
    region_code: Optional[str] = Field(default=None, min_length=2, max_length=32)
    default_category_slug: Optional[str] = Field(default=None, max_length=48)
    language: Optional[str] = Field(default=None, max_length=16)
    is_active: Optional[bool] = None
    rate_limit_seconds: Optional[int] = Field(default=None, ge=10, le=3600)
    attribution_note: Optional[str] = Field(default=None, max_length=255)


class ArticleOut(BaseModel):
    id: int
    original_headline: str
    description: Optional[str] = None
    original_url: str
    publisher_id: int
    publisher_name: str
    publisher_homepage: str
    country_code: str
    region_code: str
    category_slug: str
    published_at: datetime
    ingested_at: datetime
    language: str
    image_url: Optional[str] = None
    is_breaking: bool
    ai_summary: Optional[str] = None
    event_id: Optional[int] = None
    topics: List[str] = Field(default_factory=list)
    is_bookmarked: bool = False


class PaginatedArticlesOut(BaseModel):
    items: List[ArticleOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class EventSummaryOut(BaseModel):
    id: int
    title: str
    slug: str
    primary_category_slug: Optional[str] = None
    first_seen_at: datetime
    last_updated_at: datetime
    article_count: int
    publisher_count: int
    publishers: List[str]
    countries: List[str]
    note: str = "Article volume reflects feed coverage, not objective truth or importance."


class EventDetailOut(EventSummaryOut):
    articles: List[ArticleOut]
    volume_over_time: List[Dict[str, Any]]


class CountryDetailOut(BaseModel):
    country: CountryOut
    publishers: List[PublisherOut]
    categories: List[Dict[str, Any]]
    topics: List[Dict[str, Any]]
    recent_events: List[EventSummaryOut]
    headlines: List[ArticleOut]


class BookmarkCreate(BaseModel):
    article_id: int = Field(..., ge=1)
    notes: Optional[str] = Field(default=None, max_length=1000)


class BookmarkOut(BaseModel):
    id: int
    article_id: int
    notes: Optional[str] = None
    created_at: datetime
    article: ArticleOut


class BriefingGenerateRequest(BaseModel):
    scope: str = Field(default="global", pattern="^(global|regional|country|category|date_range|event_comparison|topic)$")
    region_code: Optional[str] = None
    country_code: Optional[str] = None
    category_slug: Optional[str] = None
    event_id: Optional[int] = None
    topic: Optional[str] = Field(default=None, max_length=120)
    date_from: Optional[datetime] = None
    date_to: Optional[datetime] = None
    max_articles: int = Field(default=12, ge=1, le=25)


class AIResultOut(BaseModel):
    id: Optional[int] = None
    task_type: str
    scope_key: str
    model_id: str
    cached: bool = False
    output_text: str
    source_attributions: List[Dict[str, Any]]
    disclaimer: str = (
        "AI-generated synthesis grounded in retrieved article metadata/excerpts. "
        "Verify critical details directly with the original publishers."
    )
    created_at: datetime


class TranslateRequest(BaseModel):
    target_language: str = Field(..., min_length=2, max_length=40)


class TopicExplainRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=120)


class IngestionRunRequest(BaseModel):
    source_ids: Optional[List[int]] = None


class IngestionLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    trigger_type: str
    started_at: datetime
    finished_at: Optional[datetime] = None
    status: str
    sources_attempted: int
    sources_succeeded: int
    sources_failed: int
    articles_fetched: int
    articles_stored: int
    duplicates_skipped: int
    error_summary: Optional[str] = None


class PreferenceUpdate(BaseModel):
    preferences: Dict[str, Any]
