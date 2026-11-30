import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Filter, RotateCcw } from "lucide-react";
import { api } from "../services/api";
import type { ArticleOut, CategoryOut, CountryOut, PaginatedArticlesOut, PublisherOut } from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { useDebounce } from "../hooks/useDebounce";
import { ArticleCard } from "../components/ArticleCard";
import { ArticleModal } from "../components/ArticleModal";
import { EmptyState, ErrorPanel, LoadingPanel } from "../components/StatusStates";

export default function LiveNewsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get("q") || "");
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [country, setCountry] = useState(searchParams.get("country") || "");
  const [publisherId, setPublisherId] = useState(searchParams.get("publisher_id") || "");
  const [breakingOnly, setBreakingOnly] = useState(searchParams.get("breaking") === "true");
  const [sort, setSort] = useState<"newest" | "oldest">(
    searchParams.get("sort") === "oldest" ? "oldest" : "newest"
  );
  const [page, setPage] = useState(Number(searchParams.get("page") || 1));

  const debouncedQ = useDebounce(q, 300);

  const [categories, setCategories] = useState<CategoryOut[]>([]);
  const [countries, setCountries] = useState<CountryOut[]>([]);
  const [publishers, setPublishers] = useState<PublisherOut[]>([]);
  const [result, setResult] = useState<PaginatedArticlesOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);

  useEffect(() => {
    void Promise.all([api.getCategories(), api.getCountries(), api.getSources()]).then(
      ([cats, ctrs, srcs]) => {
        setCategories(cats);
        setCountries(ctrs);
        setPublishers(srcs.sources);
      }
    ).catch(() => {});
  }, []);

  const fetchFeed = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        q: debouncedQ || undefined,
        category: category || undefined,
        country: country || undefined,
        publisher_id: publisherId ? Number(publisherId) : undefined,
        breaking: breakingOnly ? true : undefined,
        sort,
        page,
        page_size: 18,
      };
      const data = debouncedQ ? await api.searchNews(params) : await api.getNews(params);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load news wire.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, category, country, publisherId, breakingOnly, sort, page]);

  useEffect(() => {
    void fetchFeed();
  }, [fetchFeed]);

  const resetFilters = () => {
    setQ("");
    setCategory("");
    setCountry("");
    setPublisherId("");
    setBreakingOnly(false);
    setSort("newest");
    setPage(1);
    setSearchParams({});
  };

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">Chronological Wire</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-white">Live Global News</h1>
        </div>
        {result && (
          <div className="font-mono text-xs text-terminal-muted">
            Showing {result.items.length} of {result.total} stored articles
          </div>
        )}
      </div>

      <div className="rounded-md border border-terminal-border bg-terminal-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-terminal-muted">
            <Filter className="h-3.5 w-3.5" /> Wire Filters
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-xs text-terminal-muted hover:text-white"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Filter headlines..."
            className="lg:col-span-2 rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-100 placeholder:text-terminal-subtle focus:border-gray-500 focus:outline-none"
          />

          <select
            aria-label="Category filter"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-200"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name} ({c.article_count})
              </option>
            ))}
          </select>

          <select
            aria-label="Country filter"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setPage(1);
            }}
            className="rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-200"
          >
            <option value="">All Countries</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.article_count})
              </option>
            ))}
          </select>

          <select
            aria-label="Publisher filter"
            value={publisherId}
            onChange={(e) => {
              setPublisherId(e.target.value);
              setPage(1);
            }}
            className="rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-200"
          >
            <option value="">All Publishers</option>
            {publishers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort order"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as "newest" | "oldest");
              setPage(1);
            }}
            className="rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-200"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
          <input
            type="checkbox"
            checked={breakingOnly}
            onChange={(e) => {
              setBreakingOnly(e.target.checked);
              setPage(1);
            }}
            className="rounded border-terminal-border bg-terminal-bg accent-red-600"
          />
          Breaking-classified articles only
        </label>
      </div>

      {error && <ErrorPanel message={error} onRetry={fetchFeed} />}

      {loading ? (
        <LoadingPanel label="Loading live wire..." />
      ) : !result || result.items.length === 0 ? (
        <EmptyState
          title="No matching articles found"
          description="Try broadening your filters or trigger a live feed ingestion from the Settings page."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {result.items.map((art) => (
              <ArticleCard key={art.id} article={art} onSelect={setSelectedArticle} />
            ))}
          </div>

          {result.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-terminal-border pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-terminal-border bg-terminal-surface px-3 py-1.5 text-xs text-gray-200 disabled:opacity-40 hover:border-gray-500"
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <span className="font-mono text-xs text-terminal-muted">
                Page {result.page} of {result.total_pages}
              </span>
              <button
                type="button"
                disabled={page >= result.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded border border-terminal-border bg-terminal-surface px-3 py-1.5 text-xs text-gray-200 disabled:opacity-40 hover:border-gray-500"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}

      <ArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />
    </motion.div>
  );
}
