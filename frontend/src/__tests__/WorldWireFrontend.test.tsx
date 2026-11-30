import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "../App";
import { api, ApiError } from "../services/api";

const MOCK_ARTICLE = {
  id: 101,
  original_headline: "European Grid Operators Announce Cross-Border Interconnector Plan",
  description: "Transmission operators unveiled a multi-country clean energy interconnector.",
  original_url: "https://example.org/europe-grid",
  publisher_id: 1,
  publisher_name: "BBC World News",
  publisher_homepage: "https://www.bbc.com/news",
  country_code: "GB",
  region_code: "europe",
  category_slug: "environment",
  published_at: "2026-11-29T18:00:00Z",
  ingested_at: "2026-11-29T18:05:00Z",
  language: "en",
  image_url: null,
  is_breaking: true,
  ai_summary: null,
  event_id: 1,
  topics: ["Grid", "Europe"],
  is_bookmarked: false,
};

const MOCK_COUNTRY = {
  code: "GB",
  name: "United Kingdom",
  region_code: "europe",
  latitude: 55.3781,
  longitude: -3.436,
  supported_by_default: true,
  article_count: 1,
  publisher_count: 1,
};

beforeEach(() => {
  vi.restoreAllMocks();

  vi.spyOn(api, "getHealth").mockResolvedValue({
    status: "ok",
    service: "WORLDWIRE AI",
    timestamp: "2026-11-29T20:00:00Z",
    database: "connected",
    total_articles: 1,
    scheduler_running: true,
    ingestion_interval_minutes: 20,
    last_successful_ingestion: "2026-11-29T19:50:00Z",
    ai: {
      provider: "google-gemini",
      model: "gemini-3.5-flash-lite",
      enabled: true,
      configured: false,
      ready: false,
    },
    coverage: {
      active_sources_count: 21,
      supported_regions: ["europe"],
      supported_country_codes: ["GB"],
      supported_languages: ["en"],
      directory_countries_count: 29,
      disclosure: "Public RSS/Atom and GDELT coverage disclosure.",
    },
  });

  vi.spyOn(api, "getBookmarks").mockResolvedValue([]);
  vi.spyOn(api, "addBookmark").mockResolvedValue({
    id: 1,
    article_id: 101,
    notes: null,
    created_at: "2026-11-29T20:01:00Z",
    article: { ...MOCK_ARTICLE, is_bookmarked: true },
  });
  vi.spyOn(api, "removeBookmark").mockResolvedValue({ deleted: true, article_id: 101 });
  vi.spyOn(api, "getNews").mockResolvedValue({
    items: [MOCK_ARTICLE],
    total: 1,
    page: 1,
    page_size: 18,
    total_pages: 1,
  });
  vi.spyOn(api, "searchNews").mockResolvedValue({
    items: [MOCK_ARTICLE],
    total: 1,
    page: 1,
    page_size: 18,
    total_pages: 1,
  });
  vi.spyOn(api, "getBreakingNews").mockResolvedValue([MOCK_ARTICLE]);
  vi.spyOn(api, "getTrending").mockResolvedValue({
    window_hours: 48,
    total_recent_articles: 1,
    total_stored_articles: 1,
    trending_topics: [{ name: "Europe", slug: "europe", article_count: 1 }],
    regional_distribution: [{ region_code: "europe", region_name: "Europe", article_count: 1 }],
    category_distribution: [{ category_slug: "environment", category_name: "Environment", article_count: 1 }],
    publisher_coverage: [{ publisher_id: 1, publisher_name: "BBC World News", country_code: "GB", article_count: 1 }],
    active_events: [],
    methodology_note: "Counts reflect collected feed articles only.",
  });
  vi.spyOn(api, "getCountries").mockResolvedValue([MOCK_COUNTRY]);
  vi.spyOn(api, "getRegions").mockResolvedValue([
    { code: "europe", name: "Europe", description: "Europe", article_count: 1 },
  ]);
  vi.spyOn(api, "getCategories").mockResolvedValue([
    { slug: "environment", name: "Environment", description: "Climate", article_count: 1 },
  ]);
  vi.spyOn(api, "getSources").mockResolvedValue({ sources: [], coverage: {} as never });
  vi.spyOn(api, "getCountryDetail").mockResolvedValue({
    country: MOCK_COUNTRY,
    publishers: [],
    categories: [],
    topics: [],
    recent_events: [],
    headlines: [MOCK_ARTICLE],
  });
  vi.spyOn(api, "getAIUsage").mockResolvedValue({
    gemini_enabled: true,
    api_key_configured: false,
    ai_ready: false,
    model_id: "gemini-3.5-flash-lite",
    rpm_limit: 10,
    rpm_current: 0,
    daily_limit: 200,
    daily_used: 0,
    daily_remaining: 200,
    cache_hits_today: 0,
    prompt_tokens_today: 0,
    output_tokens_today: 0,
    recent_errors: [],
    note: "Free-tier guardrails active.",
  });
  vi.spyOn(api, "getBriefings").mockResolvedValue([]);
});

describe("WORLDWIRE AI Frontend Integration Suite", () => {
  it("renders Overview dashboard with real backend article and metrics", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/International Wire & Multi-Source Briefing/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(MOCK_ARTICLE.original_headline).length).toBeGreaterThan(0);
  });

  it("renders Live News with filtering and bookmark toggle", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/live"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(MOCK_ARTICLE.original_headline)).toBeInTheDocument();
    });

    const saveBtn = screen.getByRole("button", { name: /save article/i });
    await user.click(saveBtn);
    expect(api.addBookmark).toHaveBeenCalledWith(101);
  });

  it("renders World Map with country selection in reduced-motion/mobile 2D index fallback", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/map"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("World Coverage Map")).toBeInTheDocument();
    });

    const ukButtons = await screen.findAllByRole("button", { name: /United Kingdom/i });
    await user.click(ukButtons[0]);
    expect(api.getCountryDetail).toHaveBeenCalledWith("GB", 15);
  });

  it("executes backend search queries on Search page", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/search"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText(/Search stored headlines/i);
    await user.type(input, "Grid");

    await waitFor(() => {
      expect(api.searchNews).toHaveBeenCalledWith(expect.objectContaining({ q: "Grid" }));
    });
  });

  it("displays honest notice on AI Briefing page when Gemini key is unconfigured", async () => {
    vi.spyOn(api, "generateBriefing").mockRejectedValue(
      new ApiError("GEMINI_API_KEY is not configured on the backend.", 503, "missing_api_key")
    );

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/briefing"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Gemini AI is currently disabled or unconfigured/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /Generate Grounded Briefing/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/GEMINI_API_KEY is not configured/i);
    });
  });
});
