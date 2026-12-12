"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchTopics } from "@/lib/stories";
import type { Topic } from "@/lib/taxonomy";

/** Topic shortcuts into the story library. Renders nothing until an admin has added topics. */
export default function TopicGrid() {
  const [topics, setTopics] = useState<Topic[] | null>(null);

  useEffect(() => {
    fetchTopics({ activeOnly: true })
      .then(setTopics)
      .catch((e) => {
        console.error("Couldn't load topics:", e);
        setTopics([]);
      });
  }, []);

  if (!topics || topics.length === 0) return null;

  return (
    <section aria-labelledby="topics-heading" className="w-full">
      <div className="flex items-end justify-between gap-4 mb-6">
        <h2 id="topics-heading" className="text-3xl font-bold tracking-tight text-gray-900">
          Explore stories by topic
        </h2>
        <Link href="/stories" className="text-sm font-semibold text-accent hover:text-accent-hover shrink-0">
          All stories &rarr;
        </Link>
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {topics.map((t) => (
          <li key={t.id}>
            <Link
              href={`/stories?topic=${encodeURIComponent(t.id)}`}
              className="block h-full p-5 rounded-2xl bg-white border border-gray-100 shadow-sm hover:shadow-md hover:border-accent/30 hover:-translate-y-0.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="block font-semibold text-gray-900">{t.name}</span>
              {t.description && <span className="block text-sm text-gray-700 mt-1 leading-relaxed">{t.description}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
