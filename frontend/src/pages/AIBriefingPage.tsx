import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Cpu, ExternalLink, Sparkles } from "lucide-react";
import { api, ApiError } from "../services/api";
import type {
  AIResultOut,
  AIUsageResponse,
  BriefingGeneratePayload,
  CategoryOut,
  CountryOut,
  RegionOut,
} from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { EmptyState, ErrorPanel, LoadingPanel } from "../components/StatusStates";

export default function AIBriefingPage() {
  const [usage, setUsage] = useState<AIUsageResponse | null>(null);
  const [history, setHistory] = useState<AIResultOut[]>([]);
  const [regions, setRegions] = useState<RegionOut[]>([]);
  const [countries, setCountries] = useState<CountryOut[]>([]);
  const [categories, setCategories] = useState<CategoryOut[]>([]);

  const [scope, setScope] = useState<BriefingGeneratePayload["scope"]>("global");
  const [regionCode, setRegionCode] = useState("europe");
  const [countryCode, setCountryCode] = useState("US");
  const [categorySlug, setCategorySlug] = useState("world");
  const [topic, setTopic] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [activeBriefing, setActiveBriefing] = useState<AIResultOut | null>(null);
  const [generating, setGenerating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [u, b, r, c, cat] = await Promise.all([
        api.getAIUsage(),
        api.getBriefings(15),
        api.getRegions(),
        api.getCountries(),
        api.getCategories(),
      ]);
      setUsage(u);
      setHistory(b);
      setRegions(r);
      setCountries(c);
      setCategories(cat);
      if (b.length > 0 && !activeBriefing) setActiveBriefing(b[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load AI briefing console.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      const payload: BriefingGeneratePayload = {
        scope,
        region_code: scope === "regional" ? regionCode : undefined,
        country_code: scope === "country" ? countryCode : undefined,
        category_slug: scope === "category" ? categorySlug : undefined,
        topic: scope === "topic" ? topic.trim() : undefined,
        date_from: dateFrom ? new Date(dateFrom).toISOString() : undefined,
        date_to: dateTo ? new Date(dateTo).toISOString() : undefined,
        max_articles: 15,
      };
      const res = await api.generateBriefing(payload);
      setActiveBriefing(res);
      setHistory((prev) => [res, ...prev.filter((h) => h.id !== res.id)]);
      const updatedUsage = await api.getAIUsage();
      setUsage(updatedUsage);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to generate briefing.");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">
            Google Gemini Flash-Lite Synthesis
          </p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-white">AI Intelligence Briefings</h1>
        </div>
        {usage && (
          <div className="font-mono text-xs text-terminal-muted">
            Model: <span className="text-gray-200">{usage.model_id}</span> • Daily Quota:{" "}
            <span className="text-gray-200">
              {usage.daily_used}/{usage.daily_limit}
            </span>{" "}
            ({usage.cache_hits_today} cached)
          </div>
        )}
      </div>

      {usage && !usage.ai_ready && (
        <div className="flex items-start gap-2.5 rounded-md border border-amber-800/60 bg-amber-950/25 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <div className="font-semibold text-amber-100">Gemini AI is currently disabled or unconfigured</div>
            <p className="mt-1 leading-relaxed">
              Add <code className="font-mono">GEMINI_API_KEY</code> to <code className="font-mono">backend/.env</code>{" "}
              and ensure <code className="font-mono">GEMINI_ENABLED=true</code>, then restart FastAPI. All news browsing,
              filtering, search, and event clustering work normally without AI.
            </p>
          </div>
        </div>
      )}

      {error && <ErrorPanel message={error} />}

      {loading ? (
        <LoadingPanel label="Loading briefing generator..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <form
            onSubmit={handleGenerate}
            className="xl:col-span-4 space-y-4 rounded-md border border-terminal-border bg-terminal-surface p-5 h-fit"
          >
            <h2 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
              <Cpu className="h-4 w-4" /> Briefing Parameters
            </h2>

            <div>
              <label className="block font-mono text-[11px] uppercase text-terminal-muted mb-1">Scope</label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as BriefingGeneratePayload["scope"])}
                className="w-full rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-100"
              >
                <option value="global">Global Briefing</option>
                <option value="regional">Regional Briefing</option>
                <option value="country">Country Briefing</option>
                <option value="category">Category Briefing</option>
                <option value="date_range">Custom Date-Range Briefing</option>
                <option value="topic">Topic Explanation</option>
              </select>
            </div>

            {scope === "regional" && (
              <div>
                <label className="block font-mono text-[11px] uppercase text-terminal-muted mb-1">Region</label>
                <select
                  value={regionCode}
                  onChange={(e) => setRegionCode(e.target.value)}
                  className="w-full rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-100"
                >
                  {regions.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.name} ({r.article_count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scope === "country" && (
              <div>
                <label className="block font-mono text-[11px] uppercase text-terminal-muted mb-1">Country</label>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-100"
                >
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.article_count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scope === "category" && (
              <div>
                <label className="block font-mono text-[11px] uppercase text-terminal-muted mb-1">Category</label>
                <select
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                  className="w-full rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-100"
                >
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name} ({c.article_count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {scope === "topic" && (
              <div>
                <label className="block font-mono text-[11px] uppercase text-terminal-muted mb-1">Topic</label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. semiconductors, central bank, NATO"
                  className="w-full rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-sm text-gray-100"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-mono text-[10px] uppercase text-terminal-muted mb-1">
                  From (Optional)
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded border border-terminal-border bg-terminal-bg px-2.5 py-1.5 text-xs text-gray-200"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-terminal-muted mb-1">
                  To (Optional)
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded border border-terminal-border bg-terminal-bg px-2.5 py-1.5 text-xs text-gray-200"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 rounded bg-white px-4 py-2.5 text-xs font-semibold text-black hover:bg-gray-200 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {generating ? "Synthesizing Briefing..." : "Generate Grounded Briefing"}
            </button>

            {history.length > 0 && (
              <div className="border-t border-terminal-border pt-4 space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-terminal-muted">
                  Recent Cached Briefings
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {history.map((item, idx) => (
                    <button
                      key={item.id ?? idx}
                      type="button"
                      onClick={() => setActiveBriefing(item)}
                      className={`w-full rounded border px-2.5 py-2 text-left text-xs ${
                        activeBriefing?.id === item.id
                          ? "border-white bg-terminal-elevated text-white"
                          : "border-terminal-border bg-terminal-bg text-terminal-muted hover:text-gray-200"
                      }`}
                    >
                      <div className="font-mono text-[10px] uppercase">{item.scope_key}</div>
                      <div className="text-[10px] text-terminal-subtle">
                        {new Date(item.created_at).toLocaleString()}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>

          <div className="xl:col-span-8 rounded-md border border-terminal-border bg-terminal-surface p-6">
            {!activeBriefing ? (
              <EmptyState
                title="No briefing generated yet"
                description="Choose a scope on the left and generate an AI briefing grounded strictly in your ingested news articles."
              />
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-terminal-border pb-3">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-terminal-muted">
                      Model-Generated Briefing • {activeBriefing.scope_key}
                    </span>
                    <div className="mt-0.5 text-xs text-terminal-subtle">
                      Generated {new Date(activeBriefing.created_at).toLocaleString()} via{" "}
                      {activeBriefing.model_id} {activeBriefing.cached ? "(Served from cache)" : ""}
                    </div>
                  </div>
                </div>

                <div className="whitespace-pre-wrap text-sm leading-7 text-gray-200">
                  {activeBriefing.output_text}
                </div>

                <div className="rounded border border-terminal-border bg-terminal-bg p-3 text-xs text-terminal-muted">
                  {activeBriefing.disclaimer}
                </div>

                {activeBriefing.source_attributions.length > 0 && (
                  <div className="border-t border-terminal-border pt-4">
                    <h3 className="font-mono text-xs uppercase tracking-wider text-terminal-muted mb-2.5">
                      Attributed Source Articles ({activeBriefing.source_attributions.length})
                    </h3>
                    <div className="space-y-2">
                      {activeBriefing.source_attributions.map((src) => (
                        <a
                          key={src.article_id}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 rounded border border-terminal-border bg-terminal-bg px-3 py-2 text-xs hover:border-gray-500"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-[10px] uppercase text-terminal-muted">
                              {src.publisher}
                            </span>
                            <div className="truncate text-gray-200">{src.headline}</div>
                          </div>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-terminal-muted" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
}
