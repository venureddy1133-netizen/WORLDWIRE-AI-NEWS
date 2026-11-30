import React, { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Trash2 } from "lucide-react";
import type { ArticleOut } from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { useBookmarks } from "../hooks/useBookmarks";
import { ArticleCard } from "../components/ArticleCard";
import { ArticleModal } from "../components/ArticleModal";
import { EmptyState, LoadingPanel } from "../components/StatusStates";

export default function SavedArticlesPage() {
  const { bookmarks, loading, toggleBookmark } = useBookmarks();
  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">Reading Library</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-white">Saved Articles</h1>
        </div>
        <span className="font-mono text-xs text-terminal-muted">{bookmarks.length} bookmarked</span>
      </div>

      {loading ? (
        <LoadingPanel label="Loading saved articles..." />
      ) : bookmarks.length === 0 ? (
        <EmptyState
          title="No saved articles yet"
          description="Use the bookmark icon on any article card or inspector modal to build your reference dossier."
          action={
            <Link
              to="/live"
              className="rounded bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-gray-200"
            >
              Browse Live News
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {bookmarks.map((bm) => (
            <div key={bm.id} className="flex flex-col gap-2">
              <ArticleCard article={bm.article} onSelect={setSelectedArticle} />
              <div className="flex items-center justify-between px-1 font-mono text-[10px] text-terminal-subtle">
                <span>Saved {new Date(bm.created_at).toLocaleDateString()}</span>
                <button
                  type="button"
                  onClick={() => void toggleBookmark(bm.article_id)}
                  className="inline-flex items-center gap-1 text-red-400 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />
    </motion.div>
  );
}
