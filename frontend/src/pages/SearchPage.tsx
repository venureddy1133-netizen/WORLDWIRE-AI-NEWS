import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { api } from "../services/api";
import type { ArticleOut, CategoryOut, CountryOut, PaginatedArticlesOut, RegionOut } from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { useDebounce } from "../hooks/useDebounce";
import { ArticleCard } from "../components/ArticleCard";
import { ArticleModal } from "../components/ArticleModal";
import { EmptyState, ErrorPanel, LoadingPanel } from "../components/StatusStates";

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [region, setRegion] = useState("");
  const [country, setCountry] = useState("");
  const [category, setCategory] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [page, setPage] = useState(1);

  const debouncedQ = useDebounce(q, 320);

  const [regions, setRegions] = useState<RegionOut[]>([]);
  const [countries, setCountries] = useState<CountryOut[]>([]);
  const [categories, setCategories] = useState<CategoryOut[]>([]);
  const [result, setResult] = useState<PaginatedArticlesOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);

  useEffect(() => {
    void Promise.all([api.getRegions(), api.getCountries(), api.getCategories()]).then(
      ([r, c, cat]) => {
        setRegions(r);
        setCountries(c);
        setCategories(cat);
      }
    ).catch(() => {});
  }, []);

  const executeSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.searchNews({
        q: debouncedQ || undefined,
        region: region || undefined,
        country: country || undefined,
        category: category || undefined,
        date_from: dateFrom ? new Date(dateFrom).toISOString() : undefined,
        page,
        page_size: 18,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search request failed.");
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, region, country, category, dateFrom, page]);

  useEffect(() => {
    if (debouncedQ) setSearchParams({ q: debouncedQ }, { replace: true });
    void executeSearch();
  }, [debouncedQ, executeSearch, setSearchParams]);

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className="space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">Archive & Wire Query</p>
        <h1 className="mt-1 font-serif text-3xl font-medium text-white">Search Collected News</h1>
      </div>

      <div className="rounded-md border border-terminal-border bg-terminal-surface p-4 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-terminal-subtle" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search stored headlines and article excerpts..."
            className="w-full rounded border border-terminal-border bg-terminal-bg py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-terminal-subtle focus:border-gray-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            aria-label="Region"
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              setPage(1);
            }}
            className="rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-xs text-gray-200"
          >
            <option value="">All Regions</option>
            {regions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Country"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setPage(1);
            }}
            className="rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-xs text-gray-200"
          >
            <option value="">All Countries</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-xs text-gray-200"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Published from date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-xs text-gray-200"
          />
        </div>
      </div>

      {error && <ErrorPanel message={error} onRetry={executeSearch} />}

      {loading ? (
        <LoadingPanel label="Searching database..." />
      ) : !result || result.items.length === 0 ? (
        <EmptyState
          title="No stored records match your query"
          description="Search operates strictly over real articles ingested into the local SQLite/PostgreSQL database."
        />
      ) : (
        <>
          <div className="font-mono text-xs text-terminal-muted">{result.total} matching record(s)</div>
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
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded border border-terminal-border bg-terminal-surface px-3 py-1.5 text-xs text-gray-200 disabled:opacity-40"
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
                className="inline-flex items-center gap-1 rounded border border-terminal-border bg-terminal-surface px-3 py-1.5 text-xs text-gray-200 disabled:opacity-40"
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
