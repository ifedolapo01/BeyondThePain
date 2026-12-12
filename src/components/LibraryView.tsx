"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import LibraryCard from "@/components/LibraryCard";
import {
  LIBRARY_AUDIENCES,
  LIBRARY_CATEGORIES,
  LIBRARY_NATURES,
  LIBRARY_TYPES,
  audienceLabel,
  categoryLabel,
  fetchPublishedLibrary,
  typeLabel,
  type LibraryItem,
} from "@/lib/library";

const selectClass =
  "w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-800 focus:ring-2 focus:ring-secondary/20 focus:border-secondary outline-none cursor-pointer";

/** The curated resource library: admin-reviewed links with a named source. */
export default function LibraryView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const category = params.get("category") ?? "";
  const audience = params.get("audience") ?? "";
  const type = params.get("rtype") ?? "";
  const [searchInput, setSearchInput] = useState(params.get("q") ?? "");
  const search = searchInput.trim().toLowerCase();

  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchPublishedLibrary()
      .then((list) => !cancelled && setItems(list))
      .catch((e) => {
        console.error("Error fetching library:", e);
        if (!cancelled) setLoadError(true);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  // Keep the search box in the URL without a navigation on every keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== searchInput.trim()) setParam("q", searchInput.trim());
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const results = useMemo(
    () =>
      items.filter((i) => {
        if (category && i.category !== category) return false;
        if (audience && !i.audiences.includes(audience as LibraryItem["audiences"][number])) return false;
        if (type && i.type !== type) return false;
        if (search) {
          const haystack = `${i.title} ${i.description} ${i.source} ${categoryLabel(i.category)}`.toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      }),
    [items, category, audience, type, search]
  );

  const activeFilters = Boolean(category || audience || type || search);
  const featured = items.filter((i) => i.featured);
  const clearAll = () => {
    setSearchInput("");
    const next = new URLSearchParams();
    if (params.get("view")) next.set("view", params.get("view")!);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20" role="status">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-secondary" aria-hidden="true"></div>
        <span className="sr-only">Loading the resource library…</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className="text-center py-16 px-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">We couldn&apos;t load the library right now</h2>
        <p className="text-gray-700 mb-6">Please check your connection and try again.</p>
        <button onClick={() => window.location.reload()} className="text-secondary font-bold hover:underline">
          Try again
        </button>
      </div>
    );
  }

  const suggestCta = (
    <Link
      href="/submit?type=suggest"
      className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-secondary text-white font-semibold hover:opacity-90 shadow-md"
    >
      Suggest a resource
    </Link>
  );

  if (items.length === 0) {
    return (
      <div className="text-center py-16 px-4 bg-white rounded-2xl border border-dashed border-gray-200">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">The library is being put together</h2>
        <p className="text-gray-700 max-w-md mx-auto mb-8 leading-relaxed">
          Every resource here is checked by our team, with its source named, before it appears. Know something that has
          helped you or your family? Suggest it and we&apos;ll review it.
        </p>
        {suggestCta}
      </div>
    );
  }

  return (
    <>
      <details className="mb-6 p-4 rounded-2xl bg-white border border-gray-100 text-sm text-gray-700">
        <summary className="font-semibold text-gray-900 cursor-pointer">How to read this library</summary>
        <ul className="mt-3 space-y-2">
          {LIBRARY_NATURES.map((n) => (
            <li key={n.id}>
              <span className="font-semibold text-gray-900">{n.label}:</span> {n.description}
            </li>
          ))}
          <li>
            <span className="font-semibold text-gray-900">Community tips</span> (the other tab) are personal experience
            shared by members.
          </li>
        </ul>
      </details>

      {!activeFilters && featured.length > 0 && (
        <section aria-labelledby="featured-resources-heading" className="mb-10">
          <h2 id="featured-resources-heading" className="text-sm font-bold uppercase tracking-[0.2em] text-gray-700 mb-4">
            Featured resources
          </h2>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {featured.slice(0, 4).map((i) => (
              <li key={i.id}>
                <LibraryCard item={i} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div role="search" className="bg-white border border-gray-100 rounded-2xl shadow-sm p-4 sm:p-5 mb-6 space-y-4">
        <div>
          <label htmlFor="library-search" className="sr-only">
            Search the library
          </label>
          <input
            id="library-search"
            type="search"
            placeholder="Search by title, description or source"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="block w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-secondary/20 focus:border-secondary"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="filter-category" className="block text-xs font-semibold text-gray-700 mb-1">
              Category
            </label>
            <select id="filter-category" className={selectClass} value={category} onChange={(e) => setParam("category", e.target.value)}>
              <option value="">All categories</option>
              {LIBRARY_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-audience" className="block text-xs font-semibold text-gray-700 mb-1">
              Who it&apos;s for
            </label>
            <select id="filter-audience" className={selectClass} value={audience} onChange={(e) => setParam("audience", e.target.value)}>
              <option value="">Everyone</option>
              {LIBRARY_AUDIENCES.filter((a) => a.id !== "everyone").map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-rtype" className="block text-xs font-semibold text-gray-700 mb-1">
              Type
            </label>
            <select id="filter-rtype" className={selectClass} value={type} onChange={(e) => setParam("rtype", e.target.value)}>
              <option value="">All types</option>
              {LIBRARY_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5" aria-live="polite">
        <p className="text-sm text-gray-700">
          {results.length} {results.length === 1 ? "resource" : "resources"}
          {category ? ` in ${categoryLabel(category)}` : ""}
          {audience ? ` · for ${audienceLabel(audience).toLowerCase()}` : ""}
          {type ? ` · ${typeLabel(type).toLowerCase()}` : ""}
          {search ? ` matching “${searchInput.trim()}”` : ""}
        </p>
        {activeFilters && (
          <button onClick={clearAll} className="text-sm font-semibold text-secondary hover:underline">
            Clear filters
          </button>
        )}
      </div>

      {results.length > 0 ? (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {results.map((i) => (
            <li key={i.id}>
              <LibraryCard item={i} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-center py-14 px-4 bg-white rounded-2xl border border-dashed border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">No resources match yet</h2>
          <p className="text-gray-700 max-w-sm mx-auto mb-6">Try another filter, or suggest a resource you&apos;ve found helpful.</p>
          <div className="flex flex-wrap justify-center gap-4">
            <button onClick={clearAll} className="px-6 py-3 rounded-full border border-gray-200 font-semibold text-gray-800 hover:border-secondary">
              Clear filters
            </button>
            {suggestCta}
          </div>
        </div>
      )}

      <p className="mt-10 text-center text-sm text-gray-700">
        Know a resource that belongs here?{" "}
        <Link href="/submit?type=suggest" className="font-semibold text-secondary underline">
          Suggest it for review
        </Link>
        .
      </p>
    </>
  );
}
