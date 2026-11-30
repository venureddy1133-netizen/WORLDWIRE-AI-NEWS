import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../services/api";
import type { BookmarkOut } from "../types/api";
import { useToast } from "./useToast";

interface BookmarksContextValue {
  bookmarks: BookmarkOut[];
  bookmarkedIds: Set<number>;
  loading: boolean;
  refreshBookmarks: () => Promise<void>;
  toggleBookmark: (articleId: number) => Promise<void>;
}

const BookmarksContext = createContext<BookmarksContextValue>({
  bookmarks: [],
  bookmarkedIds: new Set(),
  loading: false,
  refreshBookmarks: async () => {},
  toggleBookmark: async () => {},
});

export function BookmarksProvider({ children }: { children: React.ReactNode }) {
  const [bookmarks, setBookmarks] = useState<BookmarkOut[]>([]);
  const [loading, setLoading] = useState(false);
  const { notify } = useToast();

  const refreshBookmarks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getBookmarks();
      setBookmarks(data);
    } catch {
      // Backend offline handled globally by layout banner
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBookmarks();
  }, [refreshBookmarks]);

  const bookmarkedIds = new Set(bookmarks.map((b) => b.article_id));

  const toggleBookmark = useCallback(
    async (articleId: number) => {
      const exists = bookmarks.some((b) => b.article_id === articleId);
      try {
        if (exists) {
          await api.removeBookmark(articleId);
          setBookmarks((prev) => prev.filter((b) => b.article_id !== articleId));
          notify("Removed from Saved Articles.", "info");
        } else {
          const added = await api.addBookmark(articleId);
          setBookmarks((prev) => [added, ...prev.filter((b) => b.article_id !== articleId)]);
          notify("Article saved to your briefing library.", "success");
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : "Failed to update bookmark.", "error");
      }
    },
    [bookmarks, notify]
  );

  return (
    <BookmarksContext.Provider
      value={{ bookmarks, bookmarkedIds, loading, refreshBookmarks, toggleBookmark }}
    >
      {children}
    </BookmarksContext.Provider>
  );
}

export function useBookmarks() {
  return useContext(BookmarksContext);
}
