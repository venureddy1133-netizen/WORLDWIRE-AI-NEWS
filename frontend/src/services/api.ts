import type {
  AIResultOut,
  AIUsageResponse,
  ArticleOut,
  BookmarkOut,
  BriefingGeneratePayload,
  CategoryOut,
  CountryDetailOut,
  CountryOut,
  CoverageDisclosure,
  EventDetailOut,
  EventSummaryOut,
  HealthResponse,
  IngestionLogOut,
  IngestionStatusResponse,
  NewsQueryParams,
  PaginatedArticlesOut,
  PublisherOut,
  RegionOut,
  SourceCreatePayload,
  TrendingResponse,
} from "../types/api";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function buildQuery(params: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      sp.set(key, String(value));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

async function request<T>(
  path: string,
  options: RequestInit & { retries?: number; adminKey?: string } = {}
): Promise<T> {
  const { retries = 1, adminKey, headers, ...fetchOpts } = options;
  const method = (fetchOpts.method || "GET").toUpperCase();
  const maxAttempts = method === "GET" ? retries + 1 : 1;

  const mergedHeaders: Record<string, string> = {
    Accept: "application/json",
    ...(fetchOpts.body ? { "Content-Type": "application/json" } : {}),
    ...(adminKey ? { "X-Admin-Key": adminKey } : {}),
    ...(headers as Record<string, string>),
  };

  let lastError: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, {
        ...fetchOpts,
        headers: mergedHeaders,
      });

      if (!response.ok) {
        let message = `Request failed (${response.status})`;
        let code: string | undefined;
        try {
          const errBody = await response.json();
          if (typeof errBody?.detail === "string") {
            message = errBody.detail;
          } else if (errBody?.detail && typeof errBody.detail === "object") {
            message = errBody.detail.message || message;
            code = errBody.detail.code;
          }
        } catch {
          // non-JSON response body
        }

        if (response.status >= 500 && attempt + 1 < maxAttempts) {
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
          continue;
        }
        throw new ApiError(message, response.status, code);
      }

      return (await response.json()) as T;
    } catch (err) {
      lastError = err;
      if (err instanceof ApiError) {
        throw err;
      }
      if (attempt + 1 < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      throw new ApiError(
        "Unable to reach the WORLDWIRE AI backend. Confirm FastAPI is running on " + API_BASE_URL,
        0,
        "network_error"
      );
    }
  }

  throw lastError instanceof Error ? lastError : new ApiError("Unknown network error", 0);
}

export const api = {
  getHealth: () => request<HealthResponse>("/api/health"),

  getNews: (params: NewsQueryParams = {}) =>
    request<PaginatedArticlesOut>(`/api/news${buildQuery(params as Record<string, unknown>)}`),

  getBreakingNews: (limit = 20) =>
    request<ArticleOut[]>(`/api/news/breaking${buildQuery({ limit })}`),

  getArticle: (articleId: number) => request<ArticleOut>(`/api/news/${articleId}`),

  searchNews: (params: NewsQueryParams = {}) =>
    request<PaginatedArticlesOut>(`/api/search${buildQuery(params as Record<string, unknown>)}`),

  getRegions: () => request<RegionOut[]>("/api/regions"),

  getCountries: (params: { region?: string; q?: string; with_articles_only?: boolean } = {}) =>
    request<CountryOut[]>(`/api/countries${buildQuery(params)}`),

  getCountryDetail: (code: string, limit = 25) =>
    request<CountryDetailOut>(`/api/countries/${encodeURIComponent(code)}${buildQuery({ limit })}`),

  getCategories: () => request<CategoryOut[]>("/api/categories"),

  getSources: (activeOnly = false) =>
    request<{ sources: PublisherOut[]; coverage: CoverageDisclosure }>(
      `/api/sources${buildQuery({ active_only: activeOnly || undefined })}`
    ),

  createSource: (payload: SourceCreatePayload, adminKey: string) =>
    request<PublisherOut>("/api/sources", {
      method: "POST",
      body: JSON.stringify(payload),
      adminKey,
    }),

  updateSource: (sourceId: number, payload: Partial<SourceCreatePayload>, adminKey: string) =>
    request<PublisherOut>(`/api/sources/${sourceId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
      adminKey,
    }),

  deleteSource: (sourceId: number, adminKey: string) =>
    request<{ deleted: boolean; source_id: number }>(`/api/sources/${sourceId}`, {
      method: "DELETE",
      adminKey,
    }),

  getEvents: (params: { category?: string; min_publishers?: number; limit?: number } = {}) =>
    request<EventSummaryOut[]>(`/api/events${buildQuery(params)}`),

  getEventDetail: (eventId: number) => request<EventDetailOut>(`/api/events/${eventId}`),

  getTrending: (hours = 48, limit = 15) =>
    request<TrendingResponse>(`/api/trending${buildQuery({ hours, limit })}`),

  getBriefings: (limit = 20) =>
    request<AIResultOut[]>(`/api/briefings${buildQuery({ limit })}`),

  generateBriefing: (payload: BriefingGeneratePayload) =>
    request<AIResultOut>("/api/briefings/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getIngestionStatus: () => request<IngestionStatusResponse>("/api/ingestion/status"),

  runIngestion: (adminKey: string, sourceIds?: number[]) =>
    request<IngestionLogOut>("/api/ingestion/run", {
      method: "POST",
      body: JSON.stringify({ source_ids: sourceIds }),
      adminKey,
    }),

  getBookmarks: () => request<BookmarkOut[]>("/api/bookmarks"),

  addBookmark: (articleId: number, notes?: string) =>
    request<BookmarkOut>("/api/bookmarks", {
      method: "POST",
      body: JSON.stringify({ article_id: articleId, notes }),
    }),

  removeBookmark: (articleId: number) =>
    request<{ deleted: boolean; article_id: number }>(`/api/bookmarks/${articleId}`, {
      method: "DELETE",
    }),

  getAIUsage: () => request<AIUsageResponse>("/api/ai/usage"),

  summarizeArticle: (articleId: number) =>
    request<AIResultOut>(`/api/ai/summarize/${articleId}`, { method: "POST" }),

  translateArticle: (articleId: number, targetLanguage: string) =>
    request<AIResultOut>(`/api/ai/translate/${articleId}`, {
      method: "POST",
      body: JSON.stringify({ target_language: targetLanguage }),
    }),

  compareEvent: (eventId: number) =>
    request<AIResultOut>(`/api/ai/compare-event/${eventId}`, { method: "POST" }),

  explainTopic: (topic: string) =>
    request<AIResultOut>("/api/ai/explain-topic", {
      method: "POST",
      body: JSON.stringify({ topic }),
    }),

  getPreferences: () => request<{ preferences: Record<string, unknown> }>("/api/preferences"),

  updatePreferences: (preferences: Record<string, unknown>) =>
    request<{ preferences: Record<string, unknown> }>("/api/preferences", {
      method: "PUT",
      body: JSON.stringify({ preferences }),
    }),
};
