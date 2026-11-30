import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { KeyRound, Play, Plus, Save, Trash2 } from "lucide-react";
import { api, ApiError } from "../services/api";
import type {
  AIUsageResponse,
  CategoryOut,
  CountryOut,
  IngestionStatusResponse,
  PublisherOut,
  RegionOut,
  SourceCreatePayload,
} from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { useToast } from "../hooks/useToast";
import { ErrorPanel, LoadingPanel } from "../components/StatusStates";

export default function SettingsPage() {
  const { notify } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aiUsage, setAiUsage] = useState<AIUsageResponse | null>(null);
  const [ingestion, setIngestion] = useState<IngestionStatusResponse | null>(null);
  const [sources, setSources] = useState<PublisherOut[]>([]);
  const [regions, setRegions] = useState<RegionOut[]>([]);
  const [countries, setCountries] = useState<CountryOut[]>([]);
  const [categories, setCategories] = useState<CategoryOut[]>([]);

  const [highContrast, setHighContrast] = useState(false);
  const [aiUiEnabled, setAiUiEnabled] = useState(true);
  const [preferredRegions, setPreferredRegions] = useState<string[]>([]);
  const [preferredCategories, setPreferredCategories] = useState<string[]>([]);
  const [refreshMinutes, setRefreshMinutes] = useState(20);

  const [adminKey, setAdminKey] = useState("");
  const [ingesting, setIngesting] = useState(false);

  const [newSource, setNewSource] = useState<SourceCreatePayload>({
    name: "",
    homepage_url: "",
    feed_url: "",
    feed_type: "rss",
    country_code: "US",
    region_code: "north-america",
    default_category_slug: "world",
    language: "en",
  });

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [u, ing, src, reg, ctr, cat, pref] = await Promise.all([
        api.getAIUsage(),
        api.getIngestionStatus(),
        api.getSources(),
        api.getRegions(),
        api.getCountries(),
        api.getCategories(),
        api.getPreferences(),
      ]);
      setAiUsage(u);
      setIngestion(ing);
      setSources(src.sources);
      setRegions(reg);
      setCountries(ctr);
      setCategories(cat);

      const p = pref.preferences || {};
      const hc = Boolean(p.high_contrast);
      setHighContrast(hc);
      document.documentElement.classList.toggle("theme-high-contrast", hc);
      setAiUiEnabled(p.ai_ui_enabled !== false);
      setPreferredRegions(Array.isArray(p.preferred_regions) ? (p.preferred_regions as string[]) : []);
      setPreferredCategories(Array.isArray(p.preferred_categories) ? (p.preferred_categories as string[]) : []);
      setRefreshMinutes(Number(p.refresh_minutes || ing.ingestion_interval_minutes || 20));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const savePreferences = async () => {
    try {
      document.documentElement.classList.toggle("theme-high-contrast", highContrast);
      await api.updatePreferences({
        high_contrast: highContrast,
        ai_ui_enabled: aiUiEnabled,
        preferred_regions: preferredRegions,
        preferred_categories: preferredCategories,
        refresh_minutes: refreshMinutes,
      });
      notify("Preferences saved to backend.", "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not save preferences.", "error");
    }
  };

  const handleRunIngestion = async () => {
    if (!adminKey.trim()) {
      notify("Enter your backend ADMIN_API_KEY first to authorize manual ingestion.", "error");
      return;
    }
    setIngesting(true);
    try {
      const log = await api.runIngestion(adminKey.trim());
      notify(
        `Ingestion ${log.status}: ${log.articles_stored} stored, ${log.duplicates_skipped} duplicates skipped.`,
        log.status === "failed" ? "error" : "success"
      );
      await loadAll();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Ingestion request failed.", "error");
    } finally {
      setIngesting(false);
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminKey.trim()) {
      notify("Enter ADMIN_API_KEY to add a news source.", "error");
      return;
    }
    try {
      await api.createSource(newSource, adminKey.trim());
      notify(`Added source "${newSource.name}".`, "success");
      setNewSource({ ...newSource, name: "", homepage_url: "", feed_url: "" });
      await loadAll();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Failed to add source.", "error");
    }
  };

  const handleToggleSource = async (src: PublisherOut) => {
    if (!adminKey.trim()) {
      notify("Enter ADMIN_API_KEY to modify sources.", "error");
      return;
    }
    try {
      await api.updateSource(src.id, { is_active: !src.is_active }, adminKey.trim());
      notify(`${src.name} ${src.is_active ? "paused" : "activated"}.`, "info");
      await loadAll();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Failed to update source.", "error");
    }
  };

  const handleDeleteSource = async (src: PublisherOut) => {
    if (!adminKey.trim()) {
      notify("Enter ADMIN_API_KEY to delete sources.", "error");
      return;
    }
    try {
      await api.deleteSource(src.id, adminKey.trim());
      notify(`Removed ${src.name}.`, "info");
      await loadAll();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : "Failed to delete source.", "error");
    }
  };

  const toggleItem = (list: string[], value: string, setter: (v: string[]) => void) => {
    setter(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className="space-y-8">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">
          Terminal Configuration & Operations
        </p>
        <h1 className="mt-1 font-serif text-3xl font-medium text-white">Settings</h1>
      </div>

      {error && <ErrorPanel message={error} onRetry={loadAll} />}

      {loading ? (
        <LoadingPanel label="Loading configuration..." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-md border border-terminal-border bg-terminal-surface p-5 space-y-4">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                Interface & Feed Preferences
              </h2>

              <label className="flex items-center justify-between text-sm text-gray-200 cursor-pointer">
                <span>High-Contrast Dark Terminal Mode</span>
                <input
                  type="checkbox"
                  checked={highContrast}
                  onChange={(e) => setHighContrast(e.target.checked)}
                  className="accent-white"
                />
              </label>

              <label className="flex items-center justify-between text-sm text-gray-200 cursor-pointer">
                <span>Show AI Analysis Controls in UI</span>
                <input
                  type="checkbox"
                  checked={aiUiEnabled}
                  onChange={(e) => setAiUiEnabled(e.target.checked)}
                  className="accent-white"
                />
              </label>

              <div>
                <label className="block font-mono text-[11px] uppercase text-terminal-muted mb-1">
                  Preferred UI Poll Interval (minutes)
                </label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={refreshMinutes}
                  onChange={(e) => setRefreshMinutes(Number(e.target.value))}
                  className="w-28 rounded border border-terminal-border bg-terminal-bg px-3 py-1.5 text-sm text-white"
                />
              </div>

              <div>
                <div className="font-mono text-[11px] uppercase text-terminal-muted mb-1.5">Preferred Regions</div>
                <div className="flex flex-wrap gap-1.5">
                  {regions.map((r) => (
                    <button
                      key={r.code}
                      type="button"
                      onClick={() => toggleItem(preferredRegions, r.code, setPreferredRegions)}
                      className={`rounded border px-2 py-1 text-xs ${
                        preferredRegions.includes(r.code)
                          ? "border-white bg-terminal-elevated text-white"
                          : "border-terminal-border bg-terminal-bg text-terminal-muted"
                      }`}
                    >
                      {r.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-mono text-[11px] uppercase text-terminal-muted mb-1.5">
                  Preferred Categories
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((c) => (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() => toggleItem(preferredCategories, c.slug, setPreferredCategories)}
                      className={`rounded border px-2 py-1 text-xs ${
                        preferredCategories.includes(c.slug)
                          ? "border-white bg-terminal-elevated text-white"
                          : "border-terminal-border bg-terminal-bg text-terminal-muted"
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void savePreferences()}
                className="inline-flex items-center gap-1.5 rounded bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-gray-200"
              >
                <Save className="h-3.5 w-3.5" /> Save Preferences
              </button>
            </section>

            <section className="rounded-md border border-terminal-border bg-terminal-surface p-5 space-y-4">
              <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                Google Gemini Flash-Lite Usage & Quota
              </h2>
              {aiUsage && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded border border-terminal-border bg-terminal-bg p-3">
                      <div className="font-mono text-[10px] text-terminal-muted">STATUS</div>
                      <div className="mt-1 font-mono text-sm text-white">
                        {aiUsage.ai_ready ? "READY" : "DISABLED / NO KEY"}
                      </div>
                    </div>
                    <div className="rounded border border-terminal-border bg-terminal-bg p-3">
                      <div className="font-mono text-[10px] text-terminal-muted">MODEL ID</div>
                      <div className="mt-1 font-mono text-sm text-white">{aiUsage.model_id}</div>
                    </div>
                    <div className="rounded border border-terminal-border bg-terminal-bg p-3">
                      <div className="font-mono text-[10px] text-terminal-muted">DAILY REQUESTS</div>
                      <div className="mt-1 font-mono text-sm text-white">
                        {aiUsage.daily_used} / {aiUsage.daily_limit}
                      </div>
                    </div>
                    <div className="rounded border border-terminal-border bg-terminal-bg p-3">
                      <div className="font-mono text-[10px] text-terminal-muted">CACHE HITS / TOKENS</div>
                      <div className="mt-1 font-mono text-sm text-white">
                        {aiUsage.cache_hits_today} hits • {aiUsage.prompt_tokens_today + aiUsage.output_tokens_today} tok
                      </div>
                    </div>
                  </div>
                  <p className="text-terminal-muted leading-relaxed">{aiUsage.note}</p>
                  <p className="text-terminal-subtle">
                    Security: The Gemini API key is strictly backend-only (backend/.env) and is never loaded into browser code.
                  </p>
                </div>
              )}
            </section>
          </div>

          <section className="rounded-md border border-terminal-border bg-terminal-surface p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-terminal-border pb-4">
              <div>
                <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-gray-300">
                  Ingestion Operations & Source Configuration
                </h2>
                <p className="mt-1 text-xs text-terminal-muted">
                  {ingestion?.coverage_mode} • Last successful run:{" "}
                  {ingestion?.last_successful_ingestion
                    ? new Date(ingestion.last_successful_ingestion).toLocaleString()
                    : "None yet"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-terminal-subtle" />
                  <input
                    type="password"
                    value={adminKey}
                    onChange={(e) => setAdminKey(e.target.value)}
                    placeholder="X-Admin-Key"
                    className="rounded border border-terminal-border bg-terminal-bg py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-terminal-subtle"
                  />
                </div>
                <button
                  type="button"
                  disabled={ingesting}
                  onClick={() => void handleRunIngestion()}
                  className="inline-flex items-center gap-1.5 rounded bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-gray-200 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {ingesting ? "Ingesting Feeds..." : "Run Ingestion Now"}
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateSource} className="grid grid-cols-1 gap-2.5 md:grid-cols-6">
              <input
                required
                placeholder="Publisher Name"
                value={newSource.name}
                onChange={(e) => setNewSource({ ...newSource, name: e.target.value })}
                className="rounded border border-terminal-border bg-terminal-bg px-3 py-1.5 text-xs text-white"
              />
              <input
                required
                type="url"
                placeholder="Homepage URL (https://...)"
                value={newSource.homepage_url}
                onChange={(e) => setNewSource({ ...newSource, homepage_url: e.target.value })}
                className="rounded border border-terminal-border bg-terminal-bg px-3 py-1.5 text-xs text-white"
              />
              <input
                required
                type="url"
                placeholder="Public RSS/Atom Feed URL"
                value={newSource.feed_url}
                onChange={(e) => setNewSource({ ...newSource, feed_url: e.target.value })}
                className="md:col-span-2 rounded border border-terminal-border bg-terminal-bg px-3 py-1.5 text-xs text-white"
              />
              <select
                value={newSource.country_code}
                onChange={(e) => {
                  const chosen = countries.find((c) => c.code === e.target.value);
                  setNewSource({
                    ...newSource,
                    country_code: e.target.value,
                    region_code: chosen?.region_code || newSource.region_code,
                  });
                }}
                className="rounded border border-terminal-border bg-terminal-bg px-2.5 py-1.5 text-xs text-gray-200"
              >
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded border border-terminal-border bg-terminal-elevated px-3 py-1.5 text-xs font-medium text-white hover:border-gray-500"
              >
                <Plus className="h-3.5 w-3.5" /> Add Source
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-terminal-border font-mono text-[10px] uppercase text-terminal-muted">
                  <tr>
                    <th className="py-2 pr-3">Publisher</th>
                    <th className="py-2 pr-3">Region / Country</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Health</th>
                    <th className="py-2 pr-3">Ingested</th>
                    <th className="py-2 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-terminal-border/70">
                  {sources.map((src) => (
                    <tr key={src.id} className="hover:bg-terminal-bg/60">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-gray-100">{src.name}</div>
                        <div className="max-w-xs truncate font-mono text-[10px] text-terminal-subtle">
                          {src.feed_url}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-terminal-muted">
                        {src.region_code} / {src.country_code}
                      </td>
                      <td className="py-2.5 pr-3 font-mono uppercase text-terminal-muted">{src.feed_type}</td>
                      <td className="py-2.5 pr-3 font-mono">
                        <span
                          className={
                            src.health?.status === "healthy"
                              ? "text-emerald-400"
                              : src.health?.status === "failing"
                              ? "text-red-400"
                              : src.health?.status === "degraded"
                              ? "text-amber-400"
                              : "text-terminal-subtle"
                          }
                        >
                          {src.health?.status || "unknown"}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-gray-300">
                        {src.health?.total_articles_ingested ?? 0}
                      </td>
                      <td className="py-2.5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleSource(src)}
                          className="rounded border border-terminal-border px-2 py-0.5 font-mono text-[10px] text-gray-200 hover:border-gray-500"
                        >
                          {src.is_active ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSource(src)}
                          aria-label={`Delete ${src.name}`}
                          className="rounded border border-red-900/60 p-1 text-red-400 hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </motion.div>
  );
}
