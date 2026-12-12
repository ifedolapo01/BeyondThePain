"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import LibraryCard, { NatureBadge } from "@/components/LibraryCard";
import BookmarkButton from "@/components/BookmarkButton";
import {
  audienceLabel,
  categoryLabel,
  fetchLibraryItem,
  fetchPublishedLibrary,
  formatDay,
  hostOf,
  natureOf,
  relatedLibraryItems,
  typeLabel,
  type LibraryItem,
} from "@/lib/library";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error" }
  | { kind: "ready"; item: LibraryItem; related: LibraryItem[] };

export default function LibraryResourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let item: LibraryItem | null;
      try {
        item = await fetchLibraryItem(id);
      } catch (e) {
        console.error("Couldn't load the resource:", e);
        if (!cancelled) setState({ kind: "error" });
        return;
      }
      if (cancelled) return;
      if (!item || item.status !== "published") {
        setState({ kind: "missing" });
        return;
      }
      setState({ kind: "ready", item, related: [] });
      // Related resources are a bonus: if they fail to load, the page still works.
      const all = await fetchPublishedLibrary().catch(() => [] as LibraryItem[]);
      if (!cancelled) setState({ kind: "ready", item, related: relatedLibraryItems(item, all) });
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state.kind === "loading") {
    return (
      <div className="flex justify-center items-center py-24" role="status">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-secondary" aria-hidden="true"></div>
        <span className="sr-only">Loading resource…</span>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="max-w-xl mx-auto pt-16 px-4 text-center" role="alert">
        <h1 className="text-2xl font-bold text-gray-900 mb-3">We couldn&apos;t load this resource</h1>
        <p className="text-gray-700">Please check your connection and try again.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 px-6 py-3 rounded-full bg-secondary text-white font-semibold hover:bg-secondary-hover"
        >
          Try again
        </button>
      </div>
    );
  }

  if (state.kind === "missing") {
    return (
      <div className="max-w-xl mx-auto pt-16 px-4 text-center">
        <h1 className="text-2xl font-bold text-gray-900 mb-3">Resource not available</h1>
        <p className="text-gray-700">This resource may have been removed or is no longer listed.</p>
        <Link href="/resources" className="text-secondary underline mt-4 inline-block">
          Back to the resource library
        </Link>
      </div>
    );
  }

  const { item, related } = state;
  const nature = natureOf(item.nature);
  const published = formatDay(item.publishedOn);
  const reviewed = formatDay(item.lastReviewedOn);

  return (
    <div className="max-w-3xl mx-auto pt-8 pb-16 px-4">
      <Link href="/resources" className="inline-block text-sm text-gray-700 hover:text-secondary mb-8 font-medium">
        &larr; Back to the resource library
      </Link>

      <article>
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <NatureBadge nature={item.nature} />
          <Link
            href={`/resources?category=${item.category}`}
            className="text-xs font-semibold text-secondary-hover bg-secondary/5 px-2.5 py-1 rounded-full hover:underline"
          >
            {categoryLabel(item.category)}
          </Link>
        </div>
        <h1 className="text-3xl md:text-4xl font-black tracking-tight text-gray-900 mb-4">{item.title}</h1>
        <p className="text-lg text-gray-800 leading-relaxed whitespace-pre-line mb-8">{item.description}</p>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 p-6 rounded-2xl bg-white border border-gray-100 mb-8 text-sm">
          <div>
            <dt className="font-semibold text-gray-600">Source</dt>
            <dd className="text-gray-900">{item.source}</dd>
          </div>
          <div>
            <dt className="font-semibold text-gray-600">Type</dt>
            <dd className="text-gray-900">{typeLabel(item.type)}</dd>
          </div>
          <div>
            <dt className="font-semibold text-gray-600">Who it&apos;s for</dt>
            <dd className="text-gray-900">{item.audiences.map(audienceLabel).join(", ")}</dd>
          </div>
          {published && (
            <div>
              <dt className="font-semibold text-gray-600">Published</dt>
              <dd className="text-gray-900">{published}</dd>
            </div>
          )}
          {reviewed && (
            <div>
              <dt className="font-semibold text-gray-600">Last reviewed</dt>
              <dd className="text-gray-900">{reviewed}</dd>
            </div>
          )}
        </dl>

        <div className="flex flex-wrap items-center gap-4 mb-8">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-secondary text-white font-semibold hover:opacity-90 shadow-md"
          >
            Open on {hostOf(item.url)}
            <span className="sr-only">(opens in a new tab)</span>
            <svg aria-hidden="true" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14 5h5v5M19 5l-9 9M5 9v10h10" />
            </svg>
          </a>
          <BookmarkButton kind="library" targetId={item.id} title={item.title} />
        </div>

        <aside aria-label="About this kind of resource" className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-800 mb-4">
          <p className="font-semibold text-gray-900 mb-1">{nature.label}</p>
          <p>{nature.description}</p>
        </aside>
        <p className="text-xs text-gray-600 mb-4">
          This links to an external website that Beyond the Pain doesn&apos;t control. Its content may have changed since we
          reviewed it.
        </p>
        {item.nature !== "support" && (
          <p className="text-xs text-gray-600">
            General information can&apos;t take your own situation into account. Always talk to a qualified healthcare
            professional about your own care, and contact emergency services if you are in a crisis.
          </p>
        )}
      </article>

      {related.length > 0 && (
        <section aria-labelledby="related-resources-heading" className="mt-14">
          <h2 id="related-resources-heading" className="text-xl font-bold text-gray-900 mb-5">
            Related resources
          </h2>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {related.map((r) => (
              <li key={r.id}>
                <LibraryCard item={r} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
