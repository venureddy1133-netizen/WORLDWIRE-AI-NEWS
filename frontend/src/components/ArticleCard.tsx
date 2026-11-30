import React from "react";
import { motion } from "framer-motion";
import { Bookmark, BookmarkCheck, Clock, ExternalLink, Layers, Sparkles } from "lucide-react";
import type { ArticleOut } from "../types/api";
import { cardVariants } from "../animations/motionPresets";
import { useBookmarks } from "../hooks/useBookmarks";

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 48) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

interface ArticleCardProps {
  article: ArticleOut;
  onSelect: (article: ArticleOut) => void;
  compact?: boolean;
}

export const ArticleCard: React.FC<ArticleCardProps> = ({ article, onSelect, compact = false }) => {
  const { bookmarkedIds, toggleBookmark } = useBookmarks();
  const isSaved = bookmarkedIds.has(article.id) || article.is_bookmarked;

  return (
    <motion.article
      variants={cardVariants}
      initial="initial"
      animate="animate"
      whileHover={{ y: -2 }}
      transition={{ duration: 0.16 }}
      className="group flex flex-col justify-between rounded-md border border-terminal-border bg-terminal-surface p-4 transition-colors hover:border-gray-600"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider text-terminal-muted">
          <div className="flex items-center gap-2">
            {article.is_breaking && (
              <span className="inline-flex items-center gap-1 rounded bg-red-600/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-400 border border-red-700/50">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                Breaking
              </span>
            )}
            <span className="text-gray-300 font-medium">{article.publisher_name}</span>
            <span className="text-terminal-subtle">•</span>
            <span>{article.country_code}</span>
            <span className="text-terminal-subtle">•</span>
            <span>{article.category_slug}</span>
          </div>
          <span className="inline-flex items-center gap-1 text-terminal-subtle">
            <Clock className="h-3 w-3" />
            {formatRelativeTime(article.published_at)}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelect(article)}
          className="mt-2.5 block text-left"
        >
          <h3
            className={`font-serif font-medium leading-snug text-gray-100 group-hover:text-white ${
              compact ? "text-base" : "text-lg"
            }`}
          >
            {article.original_headline}
          </h3>
        </button>

        {!compact && article.description && (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-terminal-muted">
            {article.description}
          </p>
        )}

        {article.topics.length > 0 && !compact && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {article.topics.slice(0, 4).map((topic) => (
              <span
                key={topic}
                className="rounded border border-terminal-border bg-terminal-bg px-2 py-0.5 font-mono text-[10px] text-terminal-muted"
              >
                {topic}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-terminal-border/80 pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelect(article)}
            className="inline-flex items-center gap-1 text-xs font-medium text-gray-300 hover:text-white"
          >
            <Sparkles className="h-3.5 w-3.5 text-terminal-muted" />
            Inspect & AI
          </button>
          {article.event_id && (
            <span className="inline-flex items-center gap-1 rounded bg-terminal-elevated px-1.5 py-0.5 font-mono text-[10px] text-gray-300">
              <Layers className="h-3 w-3" />
              Event #{article.event_id}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleBookmark(article.id)}
            aria-label={isSaved ? "Remove bookmark" : "Save article"}
            className={`rounded p-1.5 transition-colors ${
              isSaved
                ? "bg-terminal-elevated text-white"
                : "text-terminal-muted hover:bg-terminal-elevated hover:text-white"
            }`}
          >
            {isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
          </button>
          <a
            href={article.original_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded border border-terminal-border bg-terminal-bg px-2.5 py-1 text-xs font-medium text-gray-200 hover:border-gray-500 hover:text-white"
          >
            Source
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </motion.article>
  );
};
