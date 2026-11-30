import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Layers, Sparkles } from "lucide-react";
import { api, ApiError } from "../services/api";
import type { AIResultOut, ArticleOut, EventDetailOut, EventSummaryOut, TrendingResponse } from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { useGsapReveal } from "../animations/useGsapReveal";
import { ActivityAreaChart, HorizontalBarMetricChart } from "../charts/IntelligenceCharts";
import { ArticleCard } from "../components/ArticleCard";
import { ArticleModal } from "../components/ArticleModal";
import { EmptyState, ErrorPanel, LoadingPanel } from "../components/StatusStates";

export default function GlobalIntelligencePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const containerRef = useRef<HTMLDivElement>(null);

  const [events, setEvents] = useState<EventSummaryOut[]>([]);
  const [trending, setTrending] = useState<TrendingResponse | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(
    searchParams.get("event") ? Number(searchParams.get("event")) : null
  );
  const [eventDetail, setEventDetail] = useState<EventDetailOut | null>(null);
  const [comparison, setComparison] = useState<AIResultOut | null>(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [evRes, trRes] = await Promise.all([api.getEvents({ limit: 30 }), api.getTrending(72, 15)]);
        if (!active) return;
        setEvents(evRes);
        setTrending(trRes);
        if (!selectedEventId && evRes.length > 0) {
          setSelectedEventId(evRes[0].id);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load intelligence telemetry.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedEventId) return;
    let active = true;
    setComparison(null);
    setCompareError(null);
    api
      .getEventDetail(selectedEventId)
      .then((res) => {
        if (active) setEventDetail(res);
      })
      .catch(() => {
        if (active) setEventDetail(null);
      });
    return () => {
      active = false;
    };
  }, [selectedEventId]);

  useGsapReveal(containerRef, [loading]);

  const handleCompareEvent = async () => {
    if (!eventDetail) return;
    setComparing(true);
    setCompareError(null);
    try {
      const res = await api.compareEvent(eventDetail.id);
      setComparison(res);
    } catch (err) {
      setCompareError(err instanceof ApiError ? err.message : "Failed to run multi-source comparison.");
    } finally {
      setComparing(false);
    }
  };

  return (
    <motion.div
      ref={containerRef}
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="space-y-8"
    >
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">
          Multi-Source Clustering & Coverage Analytics
        </p>
        <h1 className="mt-1 font-serif text-3xl font-medium text-white">Global Intelligence</h1>
        <p className="mt-1.5 text-xs text-terminal-muted">
          {trending?.methodology_note ||
            "Article volume indicates feed coverage breadth, never objective truth or relative importance."}
        </p>
      </div>

      {error && <ErrorPanel message={error} />}

      {loading ? (
        <LoadingPanel label="Computing event clusters & publisher diversity..." />
      ) : (
        <>
          <section data-gsap-reveal className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-5 space-y-3">
              <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                <Layers className="h-4 w-4" /> Multi-Source Event Clusters ({events.length})
              </h2>
              {events.length === 0 ? (
                <EmptyState
                  title="No multi-source events clustered yet"
                  description="Once multiple publishers report on the same event during ingestion, clusters appear here with every original article preserved."
                />
              ) : (
                <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
                  {events.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setSelectedEventId(ev.id);
                        setSearchParams({ event: String(ev.id) });
                      }}
                      className={`w-full rounded-md border p-3.5 text-left transition-colors ${
                        selectedEventId === ev.id
                          ? "border-white bg-terminal-elevated"
                          : "border-terminal-border bg-terminal-surface hover:border-gray-500"
                      }`}
                    >
                      <div className="text-sm font-medium text-white">{ev.title}</div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-terminal-muted">
                        <span>{ev.publisher_count} publishers</span>
                        <span>•</span>
                        <span>{ev.article_count} articles</span>
                        <span>•</span>
                        <span>{ev.countries.join(", ") || "INTL"}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-terminal-subtle truncate">
                        {ev.publishers.join(" · ")}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="xl:col-span-7">
              <div className="rounded-md border border-terminal-border bg-terminal-surface p-5 space-y-5">
                {!eventDetail ? (
                  <EmptyState
                    title="Select an event cluster"
                    description="Inspect how different publishers cover the same event, view hourly article volume, and optionally compare reporting with Gemini."
                  />
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-terminal-border pb-4">
                      <div>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-terminal-muted">
                          Event #{eventDetail.id} • First observed{" "}
                          {new Date(eventDetail.first_seen_at).toLocaleString()}
                        </span>
                        <h3 className="mt-1 font-serif text-2xl text-white">{eventDetail.title}</h3>
                        <p className="mt-1 text-xs text-terminal-muted">{eventDetail.note}</p>
                      </div>
                      <button
                        type="button"
                        disabled={comparing}
                        onClick={() => void handleCompareEvent()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-gray-200 disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {comparing ? "Comparing..." : "Compare Reporting (AI)"}
                      </button>
                    </div>

                    {compareError && <ErrorPanel message={compareError} />}

                    {comparison && (
                      <div className="rounded border border-terminal-border bg-terminal-bg p-4">
                        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-terminal-muted">
                          <span>Model-Generated Multi-Source Comparison</span>
                          <span>
                            {comparison.model_id} {comparison.cached ? "• Cached" : ""}
                          </span>
                        </div>
                        <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-200">
                          {comparison.output_text}
                        </div>
                        <p className="mt-2.5 text-[11px] text-terminal-subtle">{comparison.disclaimer}</p>
                      </div>
                    )}

                    <div>
                      <div className="font-mono text-[11px] uppercase tracking-wider text-terminal-muted mb-2">
                        Article Volume Over Time (UTC Hour)
                      </div>
                      <ActivityAreaChart
                        data={eventDetail.volume_over_time.map((v) => ({
                          hour: v.hour.slice(11, 16),
                          count: v.count,
                        }))}
                        xKey="hour"
                        yKey="count"
                        height={160}
                        emptyLabel="No time series points available."
                      />
                    </div>

                    <div className="space-y-3">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-terminal-muted">
                        Individual Publisher Articles ({eventDetail.articles.length})
                      </div>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {eventDetail.articles.map((art) => (
                          <ArticleCard key={art.id} article={art} onSelect={setSelectedArticle} compact />
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>

          <section data-gsap-reveal className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-md border border-terminal-border bg-terminal-surface p-5">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                Emerging Topics (72h Window)
              </h2>
              <div className="mt-4">
                <HorizontalBarMetricChart
                  data={(trending?.trending_topics || []).slice(0, 10).map((t) => ({
                    name: t.name,
                    count: t.article_count,
                  }))}
                  nameKey="name"
                  valueKey="count"
                  emptyLabel="No extracted topics available yet."
                />
              </div>
            </div>

            <div className="rounded-md border border-terminal-border bg-terminal-surface p-5">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                Publisher Diversity (Article Share, 72h)
              </h2>
              <div className="mt-4">
                <HorizontalBarMetricChart
                  data={(trending?.publisher_coverage || []).slice(0, 10).map((p) => ({
                    name: `${p.publisher_name} (${p.country_code})`,
                    count: p.article_count,
                  }))}
                  nameKey="name"
                  valueKey="count"
                  barColor="#9CA3AF"
                  emptyLabel="No publisher coverage recorded in the last 72 hours."
                />
              </div>
            </div>
          </section>
        </>
      )}

      <ArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />
    </motion.div>
  );
}
