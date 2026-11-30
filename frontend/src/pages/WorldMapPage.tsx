import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Globe2, MapPin } from "lucide-react";
import { api } from "../services/api";
import type { ArticleOut, CountryDetailOut, CountryOut, RegionOut } from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { WorldGlobe } from "../globe/WorldGlobe";
import { ArticleCard } from "../components/ArticleCard";
import { ArticleModal } from "../components/ArticleModal";
import { EmptyState, ErrorPanel, LoadingPanel } from "../components/StatusStates";

export default function WorldMapPage() {
  const [regions, setRegions] = useState<RegionOut[]>([]);
  const [countries, setCountries] = useState<CountryOut[]>([]);
  const [breakingCountries, setBreakingCountries] = useState<Set<string>>(new Set());
  const [regionFilter, setRegionFilter] = useState<string>("");
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [countryDetail, setCountryDetail] = useState<CountryDetailOut | null>(null);
  const [loadingMap, setLoadingMap] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingMap(true);
      setError(null);
      try {
        const [regRes, ctrRes, brkRes] = await Promise.all([
          api.getRegions(),
          api.getCountries(),
          api.getBreakingNews(30),
        ]);
        if (!active) return;
        setRegions(regRes);
        setCountries(ctrRes);
        setBreakingCountries(new Set(brkRes.map((b) => b.country_code)));
        const firstActive = ctrRes.find((c) => c.code !== "INTL" && c.article_count > 0);
        if (firstActive) setSelectedCode(firstActive.code);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load geographic dataset.");
      } finally {
        if (active) setLoadingMap(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedCode) {
      setCountryDetail(null);
      return;
    }
    let active = true;
    setLoadingDetail(true);
    api
      .getCountryDetail(selectedCode, 15)
      .then((detail) => {
        if (active) setCountryDetail(detail);
      })
      .catch(() => {
        if (active) setCountryDetail(null);
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCode]);

  const filteredCountries = useMemo(
    () => (regionFilter ? countries.filter((c) => c.region_code === regionFilter) : countries),
    [countries, regionFilter]
  );

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">
            Interactive 3D Earth Intelligence
          </p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-white">World Coverage Map</h1>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setRegionFilter("")}
            className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
              !regionFilter
                ? "border-white bg-terminal-elevated text-white"
                : "border-terminal-border bg-terminal-surface text-terminal-muted hover:text-white"
            }`}
          >
            All Regions
          </button>
          {regions
            .filter((r) => r.code !== "global")
            .map((r) => (
              <button
                key={r.code}
                type="button"
                onClick={() => setRegionFilter(r.code)}
                className={`rounded border px-2.5 py-1 font-mono text-[11px] ${
                  regionFilter === r.code
                    ? "border-white bg-terminal-elevated text-white"
                    : "border-terminal-border bg-terminal-surface text-terminal-muted hover:text-white"
                }`}
              >
                {r.name} ({r.article_count})
              </button>
            ))}
        </div>
      </div>

      {error && <ErrorPanel message={error} />}

      {loadingMap ? (
        <LoadingPanel label="Initializing Three.js Earth & country coordinates..." />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-7 space-y-4">
            <WorldGlobe
              countries={filteredCountries}
              breakingCountryCodes={breakingCountries}
              selectedCode={selectedCode}
              onSelectCountry={setSelectedCode}
              heightClass="h-[520px]"
            />

            <div className="rounded-md border border-terminal-border bg-terminal-surface p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-terminal-muted mb-2.5">
                Countries with Collected Coverage
              </div>
              <div className="flex flex-wrap gap-1.5">
                {filteredCountries
                  .filter((c) => c.code !== "INTL" && c.article_count > 0)
                  .map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => setSelectedCode(c.code)}
                      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors ${
                        selectedCode === c.code
                          ? "border-white bg-terminal-elevated text-white"
                          : "border-terminal-border bg-terminal-bg text-gray-300 hover:border-gray-500"
                      }`}
                    >
                      <MapPin className="h-3 w-3" />
                      {c.name}
                      <span className="font-mono text-[10px] text-terminal-muted">{c.article_count}</span>
                    </button>
                  ))}
                {filteredCountries.filter((c) => c.code !== "INTL" && c.article_count > 0).length === 0 && (
                  <span className="text-xs text-terminal-subtle">
                    No country-specific articles in this region yet.
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="xl:col-span-5 space-y-4">
            <div className="rounded-md border border-terminal-border bg-terminal-surface p-5 min-h-[520px]">
              {!selectedCode ? (
                <EmptyState
                  title="Select a marker on the globe"
                  description="Click any active marker on the 3D Earth or choose a country pill below to inspect headlines, publishers, and events."
                />
              ) : loadingDetail ? (
                <LoadingPanel label={`Loading ${selectedCode} intelligence...`} />
              ) : !countryDetail ? (
                <EmptyState title="No country details available" description="Unable to load country data." />
              ) : (
                <div className="space-y-4">
                  <div className="border-b border-terminal-border pb-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-serif text-2xl text-white flex items-center gap-2">
                        <Globe2 className="h-5 w-5 text-terminal-muted" />
                        {countryDetail.country.name}
                      </h2>
                      <span className="font-mono text-xs text-terminal-muted">
                        {countryDetail.country.code} • {countryDetail.country.region_code}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-terminal-muted">
                      {countryDetail.country.article_count} articles • {countryDetail.publishers.length} configured publisher(s)
                    </p>
                  </div>

                  {countryDetail.headlines.length === 0 ? (
                    <EmptyState
                      title="No articles collected for this country"
                      description="Add or enable a feed for this country in Settings and run ingestion."
                    />
                  ) : (
                    <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1">
                      {countryDetail.headlines.map((art) => (
                        <ArticleCard key={art.id} article={art} onSelect={setSelectedArticle} compact />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />
    </motion.div>
  );
}
