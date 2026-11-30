import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Bookmark,
  Compass,
  Cpu,
  Flag,
  FolderKanban,
  Globe2,
  LayoutDashboard,
  Menu,
  Radio,
  Search,
  Settings,
  X,
} from "lucide-react";
import { api } from "../services/api";
import type { HealthResponse } from "../types/api";
import { useLenis } from "../hooks/useLenis";
import { useBookmarks } from "../hooks/useBookmarks";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/live", label: "Live News", icon: Radio },
  { to: "/map", label: "World Map", icon: Globe2 },
  { to: "/countries", label: "Countries", icon: Flag },
  { to: "/categories", label: "Categories", icon: FolderKanban },
  { to: "/intelligence", label: "Global Intelligence", icon: Compass },
  { to: "/briefing", label: "AI Briefing", icon: Cpu },
  { to: "/search", label: "Search", icon: Search },
  { to: "/saved", label: "Saved Articles", icon: Bookmark },
  { to: "/settings", label: "Settings", icon: Settings },
];

export const TerminalLayout: React.FC = () => {
  const location = useLocation();
  useLenis(location.pathname);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [backendOffline, setBackendOffline] = useState(false);
  const { bookmarks } = useBookmarks();

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    const pollMs = Number(import.meta.env.VITE_POLL_INTERVAL_MS || 60000);

    const checkHealth = async () => {
      try {
        const res = await api.getHealth();
        if (active) {
          setHealth(res);
          setBackendOffline(false);
        }
      } catch {
        if (active) setBackendOffline(true);
      }
    };

    void checkHealth();
    const interval = window.setInterval(() => void checkHealth(), Math.max(15000, pollMs));
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const lastUpdated = health?.last_successful_ingestion
    ? new Date(health.last_successful_ingestion).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Not yet ingested";

  return (
    <div className="min-h-screen bg-terminal-bg text-gray-100 flex flex-col lg:flex-row">
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col border-r border-terminal-border bg-terminal-surface sticky top-0 h-screen">
        <div className="flex items-center justify-between border-b border-terminal-border px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-red-600" />
              <span className="font-mono text-sm font-semibold tracking-[0.14em] text-white">
                WORLDWIRE AI
              </span>
            </div>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-terminal-subtle">
              Global Intelligence Terminal
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-md px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? "bg-terminal-elevated text-white font-medium border border-terminal-border"
                    : "text-terminal-muted hover:bg-terminal-bg hover:text-gray-200 border border-transparent"
                }`
              }
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4" />
                {label}
              </span>
              {to === "/saved" && bookmarks.length > 0 && (
                <span className="font-mono text-[10px] rounded bg-terminal-bg px-1.5 py-0.5 text-gray-300">
                  {bookmarks.length}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-terminal-border p-4 font-mono text-[11px] space-y-1.5 text-terminal-muted">
          <div className="flex items-center justify-between">
            <span>API Status</span>
            <span className={backendOffline ? "text-red-400" : "text-emerald-400"}>
              {backendOffline ? "OFFLINE" : "CONNECTED"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Gemini AI</span>
            <span className={health?.ai.ready ? "text-gray-200" : "text-terminal-subtle"}>
              {health?.ai.ready ? "READY" : "DISABLED"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Stored</span>
            <span className="text-gray-200">{health?.total_articles ?? 0}</span>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-terminal-border bg-terminal-bg/95 backdrop-blur-sm px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="rounded border border-terminal-border p-1.5 text-gray-300 lg:hidden"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <span className="h-2 w-2 rounded-full bg-red-600" />
              <span className="font-mono text-xs font-semibold tracking-[0.14em] text-white">
                WORLDWIRE AI
              </span>
            </div>
            <div className="hidden lg:flex items-center gap-3 font-mono text-xs text-terminal-muted">
              <span className="inline-flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-gray-400" />
                Scheduled Polling ({health?.ingestion_interval_minutes ?? 20}m)
              </span>
              <span className="text-terminal-subtle">|</span>
              <span>Last Ingestion: {lastUpdated}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 font-mono text-[11px]">
            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 ${
                backendOffline
                  ? "border-red-800/70 bg-red-950/30 text-red-300"
                  : "border-terminal-border bg-terminal-surface text-gray-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendOffline ? "bg-red-500" : "bg-emerald-400"
                }`}
              />
              {backendOffline ? "Backend Unreachable" : "Terminal Online"}
            </span>
          </div>
        </header>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.nav
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-b border-terminal-border bg-terminal-surface px-4 py-3 lg:hidden"
              aria-label="Mobile navigation"
            >
              <div className="grid grid-cols-2 gap-1.5">
                {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === "/"}
                    className={({ isActive }) =>
                      `flex items-center gap-2 rounded px-3 py-2 text-xs ${
                        isActive
                          ? "bg-terminal-elevated text-white font-medium border border-terminal-border"
                          : "text-terminal-muted hover:text-white"
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </NavLink>
                ))}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>

        {backendOffline && (
          <div className="border-b border-red-900/60 bg-red-950/30 px-4 py-2 text-xs text-red-200 lg:px-8">
            Cannot reach FastAPI backend. Start uvicorn on port 8000 (uvicorn app.main:app --reload) to load live news data.
          </div>
        )}

        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8 max-w-[1440px] w-full mx-auto">
          <Outlet context={{ health }} />
        </main>

        <footer className="border-t border-terminal-border px-4 py-4 text-[11px] text-terminal-subtle lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            WORLDWIRE AI aggregates configured public RSS/Atom feeds and optional GDELT queries. Original reporting belongs to respective publishers.
          </span>
          <span className="font-mono">
            Active Sources: {health?.coverage?.active_sources_count ?? 0} • Languages:{" "}
            {health?.coverage?.supported_languages?.join(", ") || "—"}
          </span>
        </footer>
      </div>
    </div>
  );
};
