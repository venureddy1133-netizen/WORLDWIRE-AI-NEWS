import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, BookmarkCheck, ExternalLink, Languages, Sparkles, X } from "lucide-react";
import { api, ApiError } from "../services/api";
import type { AIResultOut, ArticleOut } from "../types/api";
import { modalBackdropVariants, modalPanelVariants } from "../animations/motionPresets";
import { useBookmarks } from "../hooks/useBookmarks";

interface ArticleModalProps {
  article: ArticleOut | null;
  onClose: () => void;
}

const LANGUAGES = ["Spanish", "French", "German", "Hindi", "Japanese", "Arabic", "Portuguese"];

export const ArticleModal: React.FC<ArticleModalProps> = ({ article, onClose }) => {
  const { bookmarkedIds, toggleBookmark } = useBookmarks();
  const [summaryResult, setSummaryResult] = useState<AIResultOut | null>(null);
  const [translationResult, setTranslationResult] = useState<AIResultOut | null>(null);
  const [targetLang, setTargetLang] = useState("Spanish");
  const [loadingAI, setLoadingAI] = useState<"summary" | "translate" | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    setSummaryResult(null);
    setTranslationResult(null);
    setAiError(null);
    setLoadingAI(null);
  }, [article?.id]);

  useEffect(() => {
    if (!article) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [article, onClose]);

  const handleSummarize = async () => {
    if (!article) return;
    setLoadingAI("summary");
    setAiError(null);
    try {
      const res = await api.summarizeArticle(article.id);
      setSummaryResult(res);
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : "Failed to summarize article.");
    } finally {
      setLoadingAI(null);
    }
  };

  const handleTranslate = async () => {
    if (!article) return;
    setLoadingAI("translate");
    setAiError(null);
    try {
      const res = await api.translateArticle(article.id, targetLang);
      setTranslationResult(res);
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : "Failed to translate article.");
    } finally {
      setLoadingAI(null);
    }
  };

  return (
    <AnimatePresence>
      {article && (
        <motion.div
          variants={modalBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="article-modal-title"
        >
          <motion.div
            variants={modalPanelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-md border border-terminal-border bg-terminal-surface p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-terminal-muted">
                {article.is_breaking && (
                  <span className="rounded bg-red-600/20 px-1.5 py-0.5 text-red-400 border border-red-700/50">
                    Breaking
                  </span>
                )}
                <span className="text-gray-200">{article.publisher_name}</span>
                <span>•</span>
                <span>{article.country_code}</span>
                <span>•</span>
                <span>{article.region_code}</span>
                <span>•</span>
                <span>{new Date(article.published_at).toLocaleString()}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1 text-terminal-muted hover:bg-terminal-elevated hover:text-white"
                aria-label="Close article inspector"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <h2 id="article-modal-title" className="mt-3 font-serif text-2xl font-medium leading-snug text-white">
              {article.original_headline}
            </h2>

            {article.image_url && (
              <div className="mt-4 overflow-hidden rounded border border-terminal-border bg-terminal-bg">
                <img
                  src={article.image_url}
                  alt={article.original_headline}
                  loading="lazy"
                  className="max-h-64 w-full object-cover"
                />
              </div>
            )}

            <p className="mt-4 text-sm leading-relaxed text-gray-300">
              {article.description || "Only headline and source attribution metadata were provided in the publisher feed."}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-y border-terminal-border py-3.5">
              <a
                href={article.original_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-gray-200"
              >
                Read at {article.publisher_name}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => void toggleBookmark(article.id)}
                className="inline-flex items-center gap-1.5 rounded border border-terminal-border bg-terminal-elevated px-3 py-1.5 text-xs font-medium text-gray-200 hover:border-gray-500"
              >
                {bookmarkedIds.has(article.id) ? (
                  <>
                    <BookmarkCheck className="h-3.5 w-3.5" /> Saved
                  </>
                ) : (
                  <>
                    <Bookmark className="h-3.5 w-3.5" /> Save Article
                  </>
                )}
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs uppercase tracking-wider text-terminal-muted">
                  Gemini Flash-Lite Analysis (On-Demand)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingAI !== null}
                    onClick={() => void handleSummarize()}
                    className="inline-flex items-center gap-1.5 rounded border border-terminal-border bg-terminal-elevated px-3 py-1.5 text-xs font-medium text-gray-100 hover:border-gray-500 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {loadingAI === "summary" ? "Summarizing..." : "AI Summary"}
                  </button>

                  <div className="flex items-center gap-1">
                    <select
                      aria-label="Target language"
                      value={targetLang}
                      onChange={(e) => setTargetLang(e.target.value)}
                      className="rounded border border-terminal-border bg-terminal-bg px-2 py-1.5 text-xs text-gray-200"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={loadingAI !== null}
                      onClick={() => void handleTranslate()}
                      className="inline-flex items-center gap-1.5 rounded border border-terminal-border bg-terminal-elevated px-3 py-1.5 text-xs font-medium text-gray-100 hover:border-gray-500 disabled:opacity-50"
                    >
                      <Languages className="h-3.5 w-3.5" />
                      {loadingAI === "translate" ? "Translating..." : "Translate"}
                    </button>
                  </div>
                </div>
              </div>

              {aiError && (
                <div className="rounded border border-amber-800/60 bg-amber-950/25 p-3 text-xs text-amber-200">
                  {aiError}
                </div>
              )}

              {(summaryResult || article.ai_summary) && (
                <div className="rounded border border-terminal-border bg-terminal-bg p-4">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-terminal-muted">
                    <span>Model-Generated Summary</span>
                    {summaryResult && (
                      <span>
                        {summaryResult.model_id} {summaryResult.cached ? "• Cached" : ""}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-200">
                    {summaryResult?.output_text || article.ai_summary}
                  </div>
                  <p className="mt-3 border-t border-terminal-border pt-2 text-[11px] text-terminal-subtle">
                    AI-generated synthesis based solely on retrieved feed metadata. Verify directly with {article.publisher_name}.
                  </p>
                </div>
              )}

              {translationResult && (
                <div className="rounded border border-terminal-border bg-terminal-bg p-4">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-terminal-muted">
                    <span>AI Translation ({targetLang})</span>
                    <span>
                      {translationResult.model_id} {translationResult.cached ? "• Cached" : ""}
                    </span>
                  </div>
                  <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-200">
                    {translationResult.output_text}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
