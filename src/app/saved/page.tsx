"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { listBookmarks, setBookmark, type Bookmark } from "@/lib/engagement";
import { useVisitor } from "@/lib/visitor";
import { formatDate } from "@/lib/stories";

const SAVED_KIND: Record<string, { label: string; href: (id: string) => string }> = {
  story: { label: "Story", href: (id) => `/stories/${id}` },
  resource: { label: "Community tip", href: (id) => `/resources?view=tips#${id}` },
  library: { label: "Library resource", href: (id) => `/resources/${id}` },
};

export default function SavedPage() {
  const { uid, ready } = useVisitor();
  const [items, setItems] = useState<Bookmark[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!uid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setItems([]);
      return;
    }
    listBookmarks(uid)
      .then(setItems)
      .catch((e) => {
        console.error("Couldn't load saved items:", e);
        setError(true);
      });
  }, [uid, ready]);

  const remove = async (b: Bookmark) => {
    setItems((list) => list?.filter((i) => i.id !== b.id) ?? null);
    try {
      await setBookmark(b.kind, b.targetId, b.title, false);
    } catch {
      setItems((list) => (list ? [b, ...list] : list));
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-6 pt-8">
      <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-3">Saved</h1>
      <p className="text-gray-700 mb-8">
        Stories and resources you&apos;ve saved in this browser. They&apos;re private to you, and clearing your browser
        data removes them.
      </p>

      {error ? (
        <p role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-100 text-red-700">
          Your saved items couldn&apos;t be loaded. Please check your connection and try again.
        </p>
      ) : items === null ? (
        <p role="status" className="text-gray-600">Loading…</p>
      ) : items.length === 0 ? (
        <div className="text-center py-16 px-4 bg-white rounded-2xl border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Nothing saved yet</h2>
          <p className="text-gray-700 mb-6">Use &ldquo;Save for later&rdquo; on a story or resource to keep it here.</p>
          <Link href="/stories" className="px-6 py-3 rounded-full bg-accent text-white font-semibold hover:bg-accent-hover">
            Browse stories
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((b) => (
            <li key={b.id} className="flex items-center gap-4 p-4 bg-white rounded-2xl border border-gray-100">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">{SAVED_KIND[b.kind]?.label ?? "Saved item"}</p>
                <Link
                  href={SAVED_KIND[b.kind]?.href(b.targetId) ?? "/saved"}
                  className="font-semibold text-gray-900 hover:text-accent break-words"
                >
                  {b.title}
                </Link>
                {b.createdAtMs && <p className="text-xs text-gray-600">Saved {formatDate(b.createdAtMs)}</p>}
              </div>
              <button
                onClick={() => remove(b)}
                className="shrink-0 px-3 py-2 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100"
                aria-label={`Remove “${b.title}” from saved`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
