import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, FolderKanban } from "lucide-react";
import { api } from "../services/api";
import type { ArticleOut, CategoryOut, PaginatedArticlesOut } from "../types/api";
import { pageVariants } from "../animations/motionPresets";
import { ArticleCard } from "../components/ArticleCard";
import { ArticleModal } from "../components/ArticleModal";
import { EmptyState, ErrorPanel, LoadingPanel } from "../components/StatusStates";

export default function CategoriesPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [categories, setCategories] = useState<CategoryOut[]>([]);
  const [articlesRes, setArticlesRes] = useState<PaginatedArticlesOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<ArticleOut | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const run = async () => {
      try {
        const cats = await api.getCategories();
        if (!active) return;
        setCategories(cats);
        if (slug) {
          const news = await api.getNews({ category: slug, page: 1, page_size: 30 });
          if (active) setArticlesRes(news);
        } else {
          setArticlesRes(null);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load categories.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [slug]);

  const activeCategory = categories.find((c) => c.slug === slug);

  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit" className="space-y-6">
      {slug ? (
        <>
          <Link to="/categories" className="inline-flex items-center gap-1.5 text-xs text-terminal-muted hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> All Categories
          </Link>
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">Category Desk</p>
            <h1 className="mt-1 font-serif text-3xl font-medium text-white">
              {activeCategory?.name || slug}
            </h1>
            {activeCategory?.description && (
              <p className="mt-1 text-sm text-terminal-muted">{activeCategory.description}</p>
            )}
          </div>

          {error && <ErrorPanel message={error} />}
          {loading ? (
            <LoadingPanel label="Loading category articles..." />
          ) : !articlesRes || articlesRes.items.length === 0 ? (
            <EmptyState
              title="No articles in this category yet"
              description="Articles are assigned to categories automatically during ingestion based on source defaults and verified headline/excerpt signals."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {articlesRes.items.map((art) => (
                <ArticleCard key={art.id} article={art} onSelect={setSelectedArticle} />
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-terminal-muted">Taxonomy</p>
            <h1 className="mt-1 font-serif text-3xl font-medium text-white">News Categories</h1>
          </div>
          {error && <ErrorPanel message={error} />}
          {loading ? (
            <LoadingPanel label="Loading categories..." />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => (
                <Link
                  key={cat.slug}
                  to={`/categories/${cat.slug}`}
                  className="rounded-md border border-terminal-border bg-terminal-surface p-5 hover:border-gray-500 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-medium text-white">
                      <FolderKanban className="h-4 w-4 text-terminal-muted" />
                      {cat.name}
                    </span>
                    <span className="font-mono text-xs text-terminal-muted">{cat.article_count}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-terminal-muted">{cat.description}</p>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      <ArticleModal article={selectedArticle} onClose={() => setSelectedArticle(null)} />
    </motion.div>
  );
}
