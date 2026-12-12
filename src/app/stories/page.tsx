"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import StoryCard from "@/components/StoryCard";
import { fetchPublishedStories, fetchTopics, type StorySummary } from "@/lib/stories";
import { CONTRIBUTOR_TYPES, contributorLabel, type Topic } from "@/lib/taxonomy";
import { fetchPublishedCollections } from "@/lib/collections-client";
import type { StoryCollection } from "@/lib/collections";

const PAGE_SIZE = 12;
type Sort = "newest" | "appreciated";

const selectClass =
  "w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-800 focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none cursor-pointer";

function StoriesBrowser() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const topic = params.get("topic") ?? "";
  const type = params.get("type") ?? "";
  const featuredOnly = params.get("featured") === "1";
  const sort: Sort = params.get("sort") === "appreciated" ? "appreciated" : "newest";
  const [searchInput, setSearchInput] = useState(params.get("q") ?? "");
  const search = searchInput.trim().toLowerCase();

  const [stories, setStories] = useState<StorySummary[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [collections, setCollections] = useState<StoryCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchPublishedStories(),
      fetchTopics({ activeOnly: true }).catch(() => [] as Topic[]),
      // Optional: the page works without collections if they can't be loaded.
      fetchPublishedCollections().catch(() => [] as StoryCollection[]),
    ])
      .then(([s, t, c]) => {
        if (cancelled) return;
        setStories(s);
        setTopics(t);
        setCollections(c);
      })
      .catch((error) => {
        console.error("Error fetching stories:", error);
        if (!cancelled) setLoadError(true);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  // Only collections with at least one story a visitor can actually open.
  const visibleCollections = useMemo(() => {
    const ids = new Set(stories.map((s) => s.id));
    return collections.filter((c) => c.storyIds.some((id) => ids.has(id)));
  }, [collections, stories]);

  const topicNames = useMemo(() => new Map(topics.map((t) => [t.id, t.name])), [topics]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    setVisible(PAGE_SIZE);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  // Keep the search box in the URL without a navigation on every keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      const current = params.get("q") ?? "";
      if (current !== searchInput.trim()) setParam("q", searchInput.trim());
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const results = useMemo(() => {
    const filtered = stories.filter((s) => {
      if (topic && s.topic !== topic) return false;
      if (type && s.contributorType !== type) return false;
      if (featuredOnly && !s.featured) return false;
      if (search) {
        const haystack = `${s.title} ${s.excerpt} ${s.authorName} ${topicNames.get(s.topic ?? "") ?? ""}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });
    if (sort === "appreciated") {
      return [...filtered].sort((a, b) => b.reactionTotal - a.reactionTotal || (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
    }
    return filtered; // already newest first
  }, [stories, topic, type, featuredOnly, search, sort, topicNames]);

  const activeFilters = Boolean(topic || type || featuredOnly || search);
  const clearAll = () => {
    setSearchInput("");
    setVisible(PAGE_SIZE);
    router.replace(pathname, { scroll: false });
  };

  return (
    <>
      {visibleCollections.length > 0 && (
        <nav aria-labelledby="collections-strip" className="mb-6">
          <div className="flex items-baseline justify-between gap-4 mb-2">
            <h2 id="collections-strip" className="text-sm font-semibold text-gray-900">
              Explore collections
            </h2>
            <Link href="/collections" className="text-sm font-semibold text-accent hover:underline">
              See all
            </Link>
          </div>
          <ul className="flex flex-wrap gap-2">
            {visibleCollections.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/collections/${c.slug}`}
                  className="inline-block px-3.5 py-2 rounded-full border border-secondary/30 bg-white text-sm font-semibold text-secondary-hover hover:border-secondary hover:bg-secondary/5"
                >
                  {c.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div role="search" className="bg-white border border-gray-100 rounded-2xl shadow-sm p-4 sm:p-5 mb-8 space-y-4">
        <div className="relative">
          <label htmlFor="story-search" className="sr-only">
            Search stories
          </label>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            id="story-search"
            type="search"
            placeholder="Search by title, description or topic"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="block w-full pl-11 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="filter-topic" className="block text-xs font-semibold text-gray-700 mb-1">
              Topic
            </label>
            <select id="filter-topic" className={selectClass} value={topic} onChange={(e) => setParam("topic", e.target.value)}>
              <option value="">All topics</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-type" className="block text-xs font-semibold text-gray-700 mb-1">
              Shared by
            </label>
            <select id="filter-type" className={selectClass} value={type} onChange={(e) => setParam("type", e.target.value)}>
              <option value="">Everyone</option>
              {CONTRIBUTOR_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sort" className="block text-xs font-semibold text-gray-700 mb-1">
              Sort by
            </label>
            <select
              id="sort"
              className={selectClass}
              value={sort}
              onChange={(e) => setParam("sort", e.target.value === "newest" ? "" : e.target.value)}
            >
              <option value="newest">Newest</option>
              <option value="appreciated">Most appreciated</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-20" role="status">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent" aria-hidden="true"></div>
          <span className="sr-only">Loading stories…</span>
        </div>
      ) : loadError ? (
        <div role="alert" className="text-center py-16 px-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">We couldn&apos;t load stories right now</h2>
          <p className="text-gray-700 mb-6">Please check your connection and try again.</p>
          <button onClick={() => window.location.reload()} className="text-accent font-bold hover:underline">
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5" aria-live="polite">
            <p className="text-sm text-gray-700">
              {results.length} {results.length === 1 ? "story" : "stories"}
              {topic && topicNames.get(topic) ? ` on ${topicNames.get(topic)}` : ""}
              {type ? ` · shared by: ${contributorLabel(type)}` : ""}
              {featuredOnly ? " · community highlights only" : ""}
              {search ? ` matching “${searchInput.trim()}”` : ""}
            </p>
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-800 cursor-pointer">
              <input
                type="checkbox"
                className="w-4 h-4 accent-accent"
                checked={featuredOnly}
                onChange={(e) => setParam("featured", e.target.checked ? "1" : "")}
              />
              Community highlights only
            </label>
            {activeFilters && (
              <button onClick={clearAll} className="text-sm font-semibold text-accent hover:underline">
                Clear filters
              </button>
            )}
          </div>

          {results.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {results.slice(0, visible).map((story) => (
                  <StoryCard key={story.id} story={story} topicName={story.topic ? topicNames.get(story.topic) : null} />
                ))}
              </div>
              {visible < results.length && (
                <div className="flex justify-center mt-10">
                  <button
                    onClick={() => setVisible((v) => v + PAGE_SIZE)}
                    className="px-6 py-3 rounded-full bg-white border border-gray-200 text-gray-800 font-semibold hover:border-accent hover:text-accent transition-colors"
                  >
                    Show more stories ({results.length - visible} more)
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-16 px-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                {activeFilters ? "No stories match yet" : "No stories have been published yet"}
              </h2>
              <p className="text-gray-700 max-w-sm mx-auto mb-8 leading-relaxed">
                {activeFilters
                  ? "Try another topic or perspective, or clear your filters. Or be the first to share an experience like this."
                  : "Be the first to share your experience. Your voice can help others feel less alone."}
              </p>
              <div className="flex flex-wrap justify-center gap-4">
                {activeFilters && (
                  <button onClick={clearAll} className="px-6 py-3 rounded-full border border-gray-200 font-semibold text-gray-800 hover:border-accent">
                    Clear filters
                  </button>
                )}
                <Link
                  href="/submit"
                  className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-accent text-white hover:bg-accent-hover transition-colors font-semibold shadow-md"
                >
                  Share your story
                </Link>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

export default function StoriesPage() {
  return (
    <div className="max-w-4xl mx-auto pt-8 px-4">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-4">
          Community <span className="text-accent">Stories</span>
        </h1>
        <p className="text-gray-700 max-w-xl mx-auto">
          Experiences shared by sickle cell warriors and by the parents, caregivers, friends, teachers and
          professionals around them. Every perspective helps us understand each other better.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="flex justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent"></div>
          </div>
        }
      >
        <StoriesBrowser />
      </Suspense>
    </div>
  );
}
