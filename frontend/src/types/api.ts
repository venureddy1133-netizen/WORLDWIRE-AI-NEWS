export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  timestamp: string;
  database: string;
  total_articles: number;
  scheduler_running: boolean;
  ingestion_interval_minutes: number;
  last_successful_ingestion: string | null;
  ai: {
    provider: string;
    model: string;
    enabled: boolean;
    configured: boolean;
    ready: boolean;
  };
  coverage: CoverageDisclosure;
}

export interface CoverageDisclosure {
  active_sources_count: number;
  supported_regions: string[];
  supported_country_codes: string[];
  supported_languages: string[];
  directory_countries_count: number;
  disclosure: string;
}

export interface RegionOut {
  code: string;
  name: string;
  description: string | null;
  article_count: number;
}

export interface CountryOut {
  code: string;
  name: string;
  region_code: string;
  latitude: number | null;
  longitude: number | null;
  supported_by_default: boolean;
  article_count: number;
  publisher_count: number;
}

export interface CategoryOut {
  slug: string;
  name: string;
  description: string | null;
  article_count: number;
}

export interface SourceHealthOut {
  status: "healthy" | "degraded" | "failing" | "unknown";
  last_attempt_at: string | null;
  last_success_at: string | null;
  consecutive_failures: number;
  last_status_code: number | null;
  last_error: string | null;
  avg_latency_ms: number | null;
  total_articles_ingested: number;
}

export interface PublisherOut {
  id: number;
  name: string;
  slug: string;
  homepage_url: string;
  feed_url: string;
  feed_type: "rss" | "atom" | "gdelt" | "api";
  country_code: string;
  region_code: string;
  default_category_slug: string;
  language: string;
  is_active: boolean;
  rate_limit_seconds: number;
  attribution_note: string | null;
  health: SourceHealthOut | null;
}

export interface ArticleOut {
  id: number;
  original_headline: string;
  description: string | null;
  original_url: string;
  publisher_id: number;
  publisher_name: string;
  publisher_homepage: string;
  country_code: string;
  region_code: string;
  category_slug: string;
  published_at: string;
  ingested_at: string;
  language: string;
  image_url: string | null;
  is_breaking: boolean;
  ai_summary: string | null;
  event_id: number | null;
  topics: string[];
  is_bookmarked: boolean;
}

export interface PaginatedArticlesOut {
  items: ArticleOut[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface EventSummaryOut {
  id: number;
  title: string;
  slug: string;
  primary_category_slug: string | null;
  first_seen_at: string;
  last_updated_at: string;
  article_count: number;
  publisher_count: number;
  publishers: string[];
  countries: string[];
  note: string;
}

export interface EventDetailOut extends EventSummaryOut {
  articles: ArticleOut[];
  volume_over_time: { hour: string; count: number }[];
}

export interface CountryDetailOut {
  country: CountryOut;
  publishers: PublisherOut[];
  categories: { slug: string; article_count: number }[];
  topics: { name: string; slug: string; article_count: number }[];
  recent_events: EventSummaryOut[];
  headlines: ArticleOut[];
}

export interface TrendingResponse {
  window_hours: number;
  total_recent_articles: number;
  total_stored_articles: number;
  trending_topics: { name: string; slug: string; article_count: number }[];
  regional_distribution: { region_code: string; region_name: string; article_count: number }[];
  category_distribution: { category_slug: string; category_name: string; article_count: number }[];
  publisher_coverage: {
    publisher_id: number;
    publisher_name: string;
    country_code: string;
    article_count: number;
  }[];
  active_events: {
    id: number;
    title: string;
    article_count: number;
    publisher_count: number;
    countries: string[];
    first_seen_at: string;
    last_updated_at: string;
  }[];
  methodology_note: string;
}

export interface BookmarkOut {
  id: number;
  article_id: number;
  notes: string | null;
  created_at: string;
  article: ArticleOut;
}

export interface AIResultOut {
  id: number | null;
  task_type: string;
  scope_key: string;
  model_id: string;
  cached: boolean;
  output_text: string;
  source_attributions: {
    article_id: number;
    publisher: string;
    headline: string;
    url: string;
    published_at: string;
  }[];
  disclaimer: string;
  created_at: string;
}

export interface AIUsageResponse {
  gemini_enabled: boolean;
  api_key_configured: boolean;
  ai_ready: boolean;
  model_id: string;
  rpm_limit: number;
  rpm_current: number;
  daily_limit: number;
  daily_used: number;
  daily_remaining: number;
  cache_hits_today: number;
  prompt_tokens_today: number;
  output_tokens_today: number;
  recent_errors: {
    task_type: string;
    status: string;
    error_code: string | null;
    error_message: string | null;
    created_at: string;
  }[];
  note: string;
}

export interface IngestionLogOut {
  id: number;
  trigger_type: string;
  started_at: string;
  finished_at: string | null;
  status: string;
  sources_attempted: number;
  sources_succeeded: number;
  sources_failed: number;
  articles_fetched: number;
  articles_stored: number;
  duplicates_skipped: number;
  error_summary: string | null;
}

export interface IngestionStatusResponse {
  scheduler_enabled: boolean;
  ingestion_interval_minutes: number;
  coverage_mode: string;
  last_successful_ingestion: string | null;
  source_health_summary: Record<string, number>;
  degraded_or_failing_sources: {
    publisher_id: number;
    publisher_name: string;
    status: string;
    consecutive_failures: number;
    last_status_code: number | null;
    last_error: string | null;
    last_attempt_at: string | null;
  }[];
  recent_runs: IngestionLogOut[];
}

export interface SourceCreatePayload {
  name: string;
  homepage_url: string;
  feed_url: string;
  feed_type: "rss" | "atom" | "gdelt" | "api";
  country_code: string;
  region_code: string;
  default_category_slug: string;
  language: string;
  is_active?: boolean;
  rate_limit_seconds?: number;
  attribution_note?: string;
}

export interface NewsQueryParams {
  q?: string;
  country?: string;
  region?: string;
  category?: string;
  publisher_id?: number;
  topic?: string;
  date_from?: string;
  date_to?: string;
  breaking?: boolean;
  sort?: "newest" | "oldest";
  page?: number;
  page_size?: number;
}

export interface BriefingGeneratePayload {
  scope: "global" | "regional" | "country" | "category" | "date_range" | "event_comparison" | "topic";
  region_code?: string;
  country_code?: string;
  category_slug?: string;
  event_id?: number;
  topic?: string;
  date_from?: string;
  date_to?: string;
  max_articles?: number;
}
