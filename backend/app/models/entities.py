from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


article_topics = Table(
    "article_topics",
    Base.metadata,
    Column("article_id", Integer, ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True),
    Column("topic_id", Integer, ForeignKey("topics.id", ondelete="CASCADE"), primary_key=True),
)


class Region(Base):
    __tablename__ = "regions"

    code = Column(String(32), primary_key=True)
    name = Column(String(64), nullable=False, unique=True)
    description = Column(Text, nullable=True)

    countries = relationship("Country", back_populates="region")
    publishers = relationship("Publisher", back_populates="region")


class Country(Base):
    __tablename__ = "countries"

    code = Column(String(8), primary_key=True)  # ISO-2 or 'INTL'
    name = Column(String(100), nullable=False, index=True)
    region_code = Column(String(32), ForeignKey("regions.code"), nullable=False, index=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    supported_by_default = Column(Boolean, default=False, nullable=False)

    region = relationship("Region", back_populates="countries")
    publishers = relationship("Publisher", back_populates="country")
    articles = relationship("Article", back_populates="country")


class Category(Base):
    __tablename__ = "categories"

    slug = Column(String(48), primary_key=True)
    name = Column(String(64), nullable=False, unique=True)
    description = Column(Text, nullable=True)

    articles = relationship("Article", back_populates="category")


class Publisher(Base):
    __tablename__ = "publishers"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(140), nullable=False, index=True)
    slug = Column(String(140), nullable=False, unique=True, index=True)
    homepage_url = Column(String(512), nullable=False)
    feed_url = Column(String(1024), nullable=False, unique=True)
    feed_type = Column(String(24), nullable=False, default="rss")  # rss | atom | gdelt | api
    country_code = Column(String(8), ForeignKey("countries.code"), nullable=False, index=True)
    region_code = Column(String(32), ForeignKey("regions.code"), nullable=False, index=True)
    default_category_slug = Column(String(48), ForeignKey("categories.slug"), nullable=False, default="world")
    language = Column(String(16), nullable=False, default="en")
    is_active = Column(Boolean, nullable=False, default=True, index=True)
    rate_limit_seconds = Column(Integer, nullable=False, default=60)
    attribution_note = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    country = relationship("Country", back_populates="publishers")
    region = relationship("Region", back_populates="publishers")
    articles = relationship("Article", back_populates="publisher", cascade="all, delete-orphan")
    health = relationship("SourceHealth", back_populates="publisher", uselist=False, cascade="all, delete-orphan")


class Topic(Base):
    __tablename__ = "topics"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(80), nullable=False, unique=True)
    slug = Column(String(80), nullable=False, unique=True, index=True)

    articles = relationship("Article", secondary=article_topics, back_populates="topics")


class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    title = Column(String(320), nullable=False, index=True)
    slug = Column(String(340), nullable=False, unique=True, index=True)
    primary_category_slug = Column(String(48), ForeignKey("categories.slug"), nullable=True, index=True)
    first_seen_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    last_updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    article_count = Column(Integer, nullable=False, default=1)
    publisher_count = Column(Integer, nullable=False, default=1)
    countries_csv = Column(String(255), nullable=False, default="")
    signature_tokens = Column(Text, nullable=False, default="")

    articles = relationship("Article", back_populates="event")


class Article(Base):
    __tablename__ = "articles"

    id = Column(Integer, primary_key=True, autoincrement=True)
    original_headline = Column(String(512), nullable=False)
    normalized_headline = Column(String(512), nullable=False, index=True)
    description = Column(Text, nullable=True)
    original_url = Column(String(2048), nullable=False)
    normalized_url = Column(String(1024), nullable=False, unique=True, index=True)
    publisher_id = Column(Integer, ForeignKey("publishers.id", ondelete="CASCADE"), nullable=False, index=True)
    country_code = Column(String(8), ForeignKey("countries.code"), nullable=False, index=True)
    region_code = Column(String(32), ForeignKey("regions.code"), nullable=False, index=True)
    category_slug = Column(String(48), ForeignKey("categories.slug"), nullable=False, index=True)
    published_at = Column(DateTime(timezone=True), nullable=False, index=True)
    ingested_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    language = Column(String(16), nullable=False, default="en", index=True)
    image_url = Column(String(2048), nullable=True)
    is_breaking = Column(Boolean, nullable=False, default=False, index=True)
    content_hash = Column(String(64), nullable=False, index=True)
    token_fingerprint = Column(Text, nullable=False, default="")
    ai_summary = Column(Text, nullable=True)
    event_id = Column(Integer, ForeignKey("events.id", ondelete="SET NULL"), nullable=True, index=True)

    publisher = relationship("Publisher", back_populates="articles")
    country = relationship("Country", back_populates="articles")
    category = relationship("Category", back_populates="articles")
    event = relationship("Event", back_populates="articles")
    topics = relationship("Topic", secondary=article_topics, back_populates="articles")
    bookmarks = relationship("Bookmark", back_populates="article", cascade="all, delete-orphan")
    ai_summaries = relationship("AISummary", back_populates="article", cascade="all, delete-orphan")

    __table_args__ = (
        Index("ix_articles_region_pubdate", "region_code", "published_at"),
        Index("ix_articles_country_pubdate", "country_code", "published_at"),
        Index("ix_articles_category_pubdate", "category_slug", "published_at"),
        Index("ix_articles_breaking_pubdate", "is_breaking", "published_at"),
    )


class AISummary(Base):
    __tablename__ = "ai_summaries"

    id = Column(Integer, primary_key=True, autoincrement=True)
    article_id = Column(Integer, ForeignKey("articles.id", ondelete="CASCADE"), nullable=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id", ondelete="CASCADE"), nullable=True, index=True)
    task_type = Column(String(48), nullable=False, index=True)
    scope_key = Column(String(255), nullable=False, index=True)
    content_hash = Column(String(64), nullable=False, index=True)
    model_id = Column(String(100), nullable=False)
    output_text = Column(Text, nullable=False)
    source_attributions_json = Column(Text, nullable=False, default="[]")
    prompt_tokens = Column(Integer, nullable=True)
    output_tokens = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)

    article = relationship("Article", back_populates="ai_summaries")

    __table_args__ = (
        UniqueConstraint("task_type", "scope_key", "content_hash", name="uq_ai_summary_cache_key"),
    )


class Bookmark(Base):
    __tablename__ = "bookmarks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    article_id = Column(Integer, ForeignKey("articles.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    article = relationship("Article", back_populates="bookmarks")


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id = Column(Integer, primary_key=True, autoincrement=True)
    key = Column(String(64), nullable=False, unique=True, index=True)
    value_json = Column(Text, nullable=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class IngestionLog(Base):
    __tablename__ = "ingestion_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    trigger_type = Column(String(24), nullable=False, default="manual")
    started_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    finished_at = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(24), nullable=False, default="running")  # running | completed | partial | failed
    sources_attempted = Column(Integer, nullable=False, default=0)
    sources_succeeded = Column(Integer, nullable=False, default=0)
    sources_failed = Column(Integer, nullable=False, default=0)
    articles_fetched = Column(Integer, nullable=False, default=0)
    articles_stored = Column(Integer, nullable=False, default=0)
    duplicates_skipped = Column(Integer, nullable=False, default=0)
    error_summary = Column(Text, nullable=True)


class SourceHealth(Base):
    __tablename__ = "source_health"

    id = Column(Integer, primary_key=True, autoincrement=True)
    publisher_id = Column(Integer, ForeignKey("publishers.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    status = Column(String(24), nullable=False, default="unknown")  # healthy | degraded | failing | unknown
    last_attempt_at = Column(DateTime(timezone=True), nullable=True)
    last_success_at = Column(DateTime(timezone=True), nullable=True)
    consecutive_failures = Column(Integer, nullable=False, default=0)
    last_status_code = Column(Integer, nullable=True)
    last_error = Column(Text, nullable=True)
    avg_latency_ms = Column(Float, nullable=True)
    total_articles_ingested = Column(Integer, nullable=False, default=0)

    publisher = relationship("Publisher", back_populates="health")


class APIUsageRecord(Base):
    __tablename__ = "api_usage_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    provider = Column(String(32), nullable=False, default="gemini")
    model_id = Column(String(100), nullable=False)
    task_type = Column(String(48), nullable=False, index=True)
    status = Column(String(32), nullable=False, index=True)  # success | cached | rate_limited | quota_exhausted | error | disabled
    prompt_tokens = Column(Integer, nullable=True)
    output_tokens = Column(Integer, nullable=True)
    error_code = Column(String(64), nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
