import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Globe2, Layers, Radio, RefreshCw } from "lucide-react";
import { api } from "../services/api";
import type { ArticleOut, CountryOut, HealthResponse, TrendingResponse } from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { useGsapReveal } from "../animations/useGsapReveal";
import { ArticleCard } from "../components/ArticleCard";
import { ArticleModal } from "../components/ArticleModal";
import { EmptyState, ErrorPanel, LoadingPanel } from "../components/StatusStates";
import { WorldGlobe } from "../globe/WorldGlobe";
import { ActivityAreaChart, HorizontalBarMetricChart } from "../charts/IntelligenceCharts";

export default function OverviewPage() {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [latest, setLatest] = useState<ArticleOut[]>([]);
  const [breaking, setBreaking] = useState<ArticleOut[]>([]);
  const [trending, setTrending] = useState<TrendingResponse | null>(null);
  const [countries, setCountries] = useState<CountryOut[]>([]);
  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);
  const [selectedGlobeCountry, setSelectedGlobeCountry] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, newsRes, brkRes, trendRes, countryRes] = await Promise.all([
        api.getHealth(),
        api.getNews({ page: 1, page_size: 40, sort: "newest" }),
        api.getBreakingNews(8),
        api.getTrending(48, 12),
        api.getCountries(),
      ]);
      setHealth(h);
      setLatest(newsRes.items);
      setBreaking(brkRes);
      setTrending(trendRes);
      setCountries(countryRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load global intelligence overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useGsapReveal(containerRef, [loading, latest.length]);

  const breakingCountryCodes = useMemo(
    () => new Set(breaking.map((b) => b.country_code)),
    [breaking]
  );

  const activitySeries = useMemo(() => {
    const counts = new Map<string, number>();
    latest.forEach((art) => {
      const dt = new Date(art.published_at);
      if (Number.isNaN(dt.getTime())) return;
      const key = `${dt.getUTCMonth() + 1}/${dt.getUTCDate()} ${String(dt.getUTCHours()).padStart(2, "0")}:00`;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts.entries())
      .slice(-12)
      .reverse()
      .map(([bucket, articles]) => ({ bucket, articles }));
  }, [latest]);

  return (
    <motion.div
      ref={containerRef}
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-8"
    >
      <section
        data-gsap-pin
        className="terminal-grid-bg rounded-md border border-terminal-border bg-terminal-surface p-6 lg:p-8"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-terminal-muted">
              Global News Intelligence Terminal
            </p>
            <h1 className="mt-2 font-serif text-3xl lg:text-4xl font-medium tracking-tight text-white">
              International Wire & Multi-Source Briefing
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-terminal-muted leading-relaxed">
              {health?.coverage?.disclosure ||
                "Real-time scheduled aggregation from configured public RSS/Atom feeds and GDELT queries."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1.5 rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-xs font-medium text-gray-200 hover:border-gray-500"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <Link
              to="/briefing"
              className="inline-flex items-center gap-1.5 rounded bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-gray-200"
            >
              Generate AI Briefing
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded border border-terminal-border bg-terminal-bg p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-terminal-muted">
              Stored Articles
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-white">
              {trending?.total_stored_articles ?? health?.total_articles ?? 0}
            </div>
          </div>
          <div className="rounded border border-terminal-border bg-terminal-bg p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-terminal-muted">
              Breaking Signals
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-red-400">
              {breaking.length}
            </div>
          </div>
          <div className="rounded border border-terminal-border bg-terminal-bg p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-terminal-muted">
              Active Event Clusters
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-white">
              {trending?.active_events.length ?? 0}
            </div>
          </div>
          <div className="rounded border border-terminal-border bg-terminal-bg p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-terminal-muted">
              Configured Feeds
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-white">
              {health?.coverage?.active_sources_count ?? 0}
            </div>
          </div>
        </div>
      </section>

      {error && <ErrorPanel message={error} onRetry={loadOverview} />}

      {loading ? (
        <LoadingPanel label="Synchronizing global news desk..." />
      ) : (
        <>
          {breaking.length > 0 && (
            <section data-gsap-reveal className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-red-400">
                  <Radio className="h-4 w-4" />
                  Breaking News Feed
                </h2>
                <Link to="/live?breaking=true" className="text-xs text-terminal-muted hover:text-white">
                  View all breaking →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                {breaking.slice(0, 4).map((art) => (
                  <ArticleCard key={art.id} article={art} onSelect={setSelectedArticle} compact />
                ))}
              </div>
            </section>
          )}

          <section data-gsap-reveal className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                  <Globe2 className="h-4 w-4" />
                  Interactive Global Coverage Map
                </h2>
                <Link to="/map" className="text-xs text-terminal-muted hover:text-white">
                  Open full 3D World Map →
                </Link>
              </div>
              <WorldGlobe
                countries={countries}
                breakingCountryCodes={breakingCountryCodes}
                selectedCode={selectedGlobeCountry}
                onSelectCountry={(code) => {
                  setSelectedGlobeCountry(code);
                  navigate(`/countries/${code}`);
                }}
                heightClass="h-[380px]"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                  <Layers className="h-4 w-4" />
                  Recently Updated Events
                </h2>
                <Link to="/intelligence" className="text-xs text-terminal-muted hover:text-white">
                  Intelligence →
                </Link>
              </div>
              <div className="rounded-md border border-terminal-border bg-terminal-surface p-4 space-y-3">
                {!trending || trending.active_events.length === 0 ? (
                  <EmptyState
                    title="No multi-source event clusters yet"
                    description="Clusters form automatically when two or more distinct publishers report on the same story."
                  />
                ) : (
                  trending.active_events.slice(0, 6).map((ev) => (
                    <Link
                      key={ev.id}
                      to={`/intelligence?event=${ev.id}`}
                      className="block rounded border border-terminal-border bg-terminal-bg p-3 hover:border-gray-500 transition-colors"
                    >
                      <div className="text-sm font-medium text-gray-100 line-clamp-2">{ev.title}</div>
                      <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-terminal-muted">
                        <span>
                          {ev.publisher_count} publishers • {ev.article_count} articles
                        </span>
                        <span>{ev.countries.join(", ") || "INTL"}</span>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </section>

          <section data-gsap-reveal className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                Latest Global Headlines
              </h2>
              <Link to="/live" className="text-xs text-terminal-muted hover:text-white">
                Open Live Wire →
              </Link>
            </div>
            {latest.length === 0 ? (
              <EmptyState
                title="No articles collected yet"
                description="Trigger an ingestion cycle from Settings (using your X-Admin-Key) or wait for the scheduled APScheduler run to populate real feeds."
                action={
                  <Link
                    to="/settings"
                    className="inline-flex items-center gap-1.5 rounded bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-gray-200"
                  >
                    Open Ingestion & Settings
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {latest.slice(0, 9).map((article) => (
                  <ArticleCard key={article.id} article={article} onSelect={setSelectedArticle} />
                ))}
              </div>
            )}
          </section>

          <section data-gsap-reveal className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-md border border-terminal-border bg-terminal-surface p-5">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                Regional Distribution (48h)
              </h3>
              <div className="mt-4">
                <HorizontalBarMetricChart
                  data={(trending?.regional_distribution || []).map((r) => ({
                    name: r.region_name,
                    count: r.article_count,
                  }))}
                  nameKey="name"
                  valueKey="count"
                  emptyLabel="No regional article distribution available yet."
                />
              </div>
            </div>

            <div className="rounded-md border border-terminal-border bg-terminal-surface p-5">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                Category Distribution (48h)
              </h3>
              <div className="mt-4">
                <HorizontalBarMetricChart
                  data={(trending?.category_distribution || []).slice(0, 10).map((c) => ({
                    name: c.category_name,
                    count: c.article_count,
                  }))}
                  nameKey="name"
                  valueKey="count"
                  barColor="#9CA3AF"
                  emptyLabel="No categorized articles stored yet."
                />
              </div>
            </div>

            <div className="rounded-md border border-terminal-border bg-terminal-surface p-5">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                Collected News Activity Over Time (UTC)
              </h3>
              <div className="mt-4">
                <ActivityAreaChart
                  data={activitySeries}
                  xKey="bucket"
                  yKey="articles"
                  emptyLabel="Not enough timestamped articles to plot activity yet."
                />
              </div>
            </div>

            <div className="rounded-md border border-terminal-border bg-terminal-surface p-5">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                Publisher Coverage & Trending Topics
              </h3>
              <div className="mt-4">
                <HorizontalBarMetricChart
                  data={(trending?.publisher_coverage || []).slice(0, 8).map((p) => ({
                    name: p.publisher_name,
                    count: p.article_count,
                  }))}
                  nameKey="name"
                  valueKey="count"
                  barColor="#6B7280"
                  height={190}
                  emptyLabel="No publisher coverage counts recorded yet."
                />
              </div>
              {trending && trending.trending_topics.length > 0 && (
                <div className="mt-4 border-t border-terminal-border pt-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-terminal-muted mb-2">
                    Trending Topics
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {trending.trending_topics.map((t) => (
                      <Link
                        key={t.slug}
                        to={`/search?q=${encodeURIComponent(t.name)}`}
                        className="rounded border border-terminal-border bg-terminal-bg px-2 py-1 font-mono text-[11px] text-gray-200 hover:border-gray-500"
                      >
                        {t.name} <span className="text-terminal-subtle">({t.article_count})</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        </>
      )}

      <ArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />
    </motion.div>
  );
}
