"use client";

import { useEffect, useState } from "react";
import StoryCard from "@/components/StoryCard";
import { fetchRelatedStories, type StorySummary } from "@/lib/stories";
import type { ContributorTypeId } from "@/lib/taxonomy";

/** "More stories you might relate to": loads after the story itself, and stays hidden if there are none. */
export default function RelatedStories({ id, topic, contributorType }: { id: string; topic: string | null; contributorType: ContributorTypeId }) {
  const [related, setRelated] = useState<StorySummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchRelatedStories({ id, topic, contributorType })
      .then((r) => !cancelled && setRelated(r))
      .catch((e) => console.error("Couldn't load related stories:", e));
    return () => {
      cancelled = true;
    };
  }, [id, topic, contributorType]);

  if (related.length === 0) return null;
  return (
    <section className="max-w-3xl mx-auto mt-12" aria-labelledby="related-heading">
      <h2 id="related-heading" className="text-2xl font-bold text-gray-900 mb-6">
        More stories you might relate to
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {related.map((s) => (
          <StoryCard key={s.id} story={s} />
        ))}
      </div>
    </section>
  );
}
