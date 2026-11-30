import React, { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { TerminalLayout } from "./layouts/TerminalLayout";
import { BookmarksProvider } from "./hooks/useBookmarks";
import { ToastProvider } from "./hooks/useToast";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { LoadingPanel } from "./components/StatusStates";

const OverviewPage = lazy(() => import("./pages/OverviewPage"));
const LiveNewsPage = lazy(() => import("./pages/LiveNewsPage"));
const WorldMapPage = lazy(() => import("./pages/WorldMapPage"));
const CountriesPage = lazy(() => import("./pages/CountriesPage"));
const CategoriesPage = lazy(() => import("./pages/CategoriesPage"));
const GlobalIntelligencePage = lazy(() => import("./pages/GlobalIntelligencePage"));
const AIBriefingPage = lazy(() => import("./pages/AIBriefingPage"));
const SearchPage = lazy(() => import("./pages/SearchPage"));
const SavedArticlesPage = lazy(() => import("./pages/SavedArticlesPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route element={<TerminalLayout />}>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/live" element={<LiveNewsPage />} />
          <Route path="/map" element={<WorldMapPage />} />
          <Route path="/countries" element={<CountriesPage />} />
          <Route path="/countries/:code" element={<CountriesPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/categories/:slug" element={<CategoriesPage />} />
          <Route path="/intelligence" element={<GlobalIntelligencePage />} />
          <Route path="/briefing" element={<AIBriefingPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/saved" element={<SavedArticlesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AnimatePresence>
  );
}

export function AppRoutes() {
  return (
    <ErrorBoundary fallbackTitle="WORLDWIRE AI Interface Error">
      <ToastProvider>
        <BookmarksProvider>
          <Suspense fallback={<LoadingPanel label="Loading module..." />}>
            <AnimatedRoutes />
          </Suspense>
        </BookmarksProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
