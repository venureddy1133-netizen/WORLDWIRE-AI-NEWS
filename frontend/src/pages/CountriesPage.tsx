import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Search } from "lucide-react";
import { api } from "../services/api";
import type { ArticleOut, CountryDetailOut, CountryOut } from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { useDebounce } from "../hooks/useDebounce";
import { ArticleCard } from "../components/ArticleCard";
import { ArticleModal } from "../components/ArticleModal";
import { EmptyState, ErrorPanel, LoadingPanel } from "../components/StatusStates";

export default function CountriesPage() {
  const { code } = useParams<{ code?: string }>();
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query, 250);

  const [countries, setCountries] = useState<CountryOut[]>([]);
  const [detail, setDetail] = useState<CountryDetailOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    if (code) {
      api
        .getCountryDetail(code, 30)
        .then((res) => {
          if (active) setDetail(res);
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : "Failed to load country page.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      api
        .getCountries({ q: debouncedQuery || undefined })
        .then((res) => {
          if (active) setCountries(res);
        })
        .catch((err) => {
          if (active) setError(err instanceof Error ? err.message : "Failed to load countries.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [code, debouncedQuery]);

  if (code) {
    return (
      <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className="space-y-6">
        <Link to="/countries" className="inline-flex items-center gap-1.5 text-xs text-terminal-muted hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Country Directory
        </Link>

        {error && <ErrorPanel message={error} />}
        {loading ? (
          <LoadingPanel label={`Loading ${code.toUpperCase()} dossier...`} />
        ) : !detail ? (
          <EmptyState title="Country not found" description="Select a supported country from the directory." />
        ) : (
          <>
            <div className="rounded-md border border-terminal-border bg-terminal-surface p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="font-serif text-3xl font-medium text-white">{detail.country.name}</h1>
                <span className="font-mono text-xs uppercase text-terminal-muted">
                  {detail.country.code} • {detail.country.region_code}
                </span>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded border border-terminal-border bg-terminal-bg p-3">
                  <div className="font-mono text-[10px] uppercase text-terminal-muted">Publishers</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {detail.publishers.length > 0 ? (
                      detail.publishers.map((p) => (
                        <span key={p.id} className="rounded bg-terminal-surface px-2 py-0.5 text-xs text-gray-200">
                          {p.name}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-terminal-subtle">No default publisher configured</span>
                    )}
                  </div>
                </div>
                <div className="rounded border border-terminal-border bg-terminal-bg p-3">
                  <div className="font-mono text-[10px] uppercase text-terminal-muted">Categories</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {detail.categories.length > 0 ? (
                      detail.categories.map((c) => (
                        <span key={c.slug} className="font-mono text-[11px] text-gray-300">
                          {c.slug} ({c.article_count})
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-terminal-subtle">None yet</span>
                    )}
                  </div>
                </div>
                <div className="rounded border border-terminal-border bg-terminal-bg p-3">
                  <div className="font-mono text-[10px] uppercase text-terminal-muted">Top Topics</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {detail.topics.length > 0 ? (
                      detail.topics.slice(0, 6).map((t) => (
                        <span key={t.slug} className="rounded border border-terminal-border px-1.5 py-0.5 font-mono text-[10px] text-gray-300">
                          {t.name}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-terminal-subtle">None yet</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {detail.headlines.length === 0 ? (
              <EmptyState
                title={`No articles stored for ${detail.country.name}`}
                description="This country has no ingested articles yet. Configure a permitted public RSS feed in Settings if needed."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {detail.headlines.map((art) => (
                  <ArticleCard key={art.id} article={art} onSelect={setSelectedArticle} />
                ))}
              </div>
            )}
          </>
        )}

        <ArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />
      </motion.div>
    );
  }

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">Geographic Directory</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-white">Countries</h1>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-terminal-subtle" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search country or ISO code..."
            className="w-full rounded border border-terminal-border bg-terminal-surface py-2 pl-9 pr-3 text-sm text-gray-100 placeholder:text-terminal-subtle focus:border-gray-500 focus:outline-none"
          />
        </div>
      </div>

      {error && <ErrorPanel message={error} />}
      {loading ? (
        <LoadingPanel label="Loading country directory..." />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {countries.map((c) => (
            <Link
              key={c.code}
              to={`/countries/${c.code}`}
              className="rounded-md border border-terminal-border bg-terminal-surface p-4 hover:border-gray-500 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-gray-100">{c.name}</span>
                <span className="font-mono text-xs text-terminal-muted">{c.code}</span>
              </div>
              <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-terminal-muted">
                <span>{c.region_code}</span>
                <span>{c.article_count} articles</span>
              </div>
              <div className="mt-2 font-mono text-[10px] text-terminal-subtle">
                {c.supported_by_default ? "Default feed configured" : "Add custom feed in Settings"}
              </div>
            </Link>
          ))}
        </div>
      )}
    </motion.div>
  );
}
