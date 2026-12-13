"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import StoryCard from "@/components/StoryCard";
import { collection, query, orderBy, limit, where } from "firebase/firestore";
import { getDocsOnline } from "@/lib/firestore-read";
import { db } from "@/lib/firebase";
import { STATUS } from "@/lib/moderation";
import { toStorySummary, type StorySummary } from "@/lib/stories";
import { fetchFeaturedStoryDocs } from "@/lib/engagement";

/**
 * Community highlights: stories a moderator has chosen to feature (most recently
 * featured first). Chosen by people, not by reaction counts, so it never becomes a
 * popularity contest. Falls back to the newest story until something is featured.
 */
export default function FeaturedStories() {
  const [featured, setFeatured] = useState<StorySummary[]>([]);
  const [latest, setLatest] = useState<StorySummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const docs = await fetchFeaturedStoryDocs(3);
        if (docs.length > 0) {
          setFeatured(docs.map(toStorySummary));
          return;
        }
        const newest = await getDocsOnline(
          query(collection(db, "stories"), where("status", "==", STATUS.published), orderBy("createdAt", "desc"), limit(1))
        );
        setLatest(newest.docs[0] ? toStorySummary(newest.docs[0]) : null);
      } catch (error) {
        console.error("Error fetching highlights:", error);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const header = (title: string, note?: string) => (
    <div className="flex items-end justify-between gap-4 mb-6">
      <div>
        <h2 id="featured-heading" className="text-3xl font-bold tracking-tight text-accent">
          {title}
        </h2>
        {note && <p className="text-sm text-gray-700 mt-1">{note}</p>}
      </div>
      <Link href="/stories" className="text-sm font-semibold text-accent hover:text-accent-hover shrink-0">
        View all &rarr;
      </Link>
    </div>
  );

  if (loading) {
    return (
      <div className="flex justify-center items-center py-10" role="status">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent" aria-hidden="true"></div>
        <span className="sr-only">Loading…</span>
      </div>
    );
  }

  if (featured.length > 0) {
    const [first, ...rest] = featured;
    return (
      <div>
        {header("Community highlights", "Stories our moderators chose to share with everyone.")}
        <StoryCard story={first} />
        {rest.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
            {rest.map((s) => (
              <StoryCard key={s.id} story={s} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {header("Latest story")}
      {latest ? <StoryCard story={latest} /> : <p className="text-center py-10 text-gray-700">No stories shared yet. Be the first!</p>}
    </div>
  );
}
