import type { Metadata } from "next";
import Link from "next/link";

import { getCollectionStories, getPublishedCollections } from "@/lib/collections-server";

// Rendered per request; the reads underneath are cached for a few minutes, so a
// newly published collection shows within about a minute.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Story collections · Beyond the Pain",
  description: "Stories grouped around shared experiences of life with sickle cell, chosen by the Beyond the Pain team.",
  alternates: { canonical: "/collections" },
};

export default async function CollectionsPage() {
  const collections = await getPublishedCollections();
  const withStories = await Promise.all(
    collections.map(async (c) => ({ ...c, stories: await getCollectionStories(c.storyIds, { revalidateSeconds: 300 }) })),
  );
  const visible = withStories.filter((c) => c.stories.length > 0);

  return (
    <div className="max-w-6xl mx-auto px-4 pt-8">
      <header className="max-w-2xl mx-auto text-center mb-12">
        <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-4">
          Story <span className="text-accent">collections</span>
        </h1>
        <p className="text-lg text-gray-700 leading-relaxed">
          Stories gathered around experiences many people share. Some are hopeful, some are hard, and all of them are real.
        </p>
      </header>

      {visible.length === 0 ? (
        <div className="max-w-2xl mx-auto text-center py-16 px-6 rounded-2xl border border-dashed border-gray-300 bg-white">
          <p className="text-xl font-semibold text-gray-900">No collections yet</p>
          <p className="text-gray-700 mt-2">
            Our team is putting the first collections together. In the meantime, you can browse every story.
          </p>
          <Link href="/stories" className="inline-block mt-6 px-6 py-3 rounded-full bg-accent text-white font-semibold hover:bg-accent-hover">
            Browse all stories
          </Link>
        </div>
      ) : (
        <ul className="grid gap-6 md:grid-cols-2">
          {visible.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/collections/${c.slug}`}
                className="group h-full flex flex-col p-7 rounded-2xl bg-white border border-gray-100 shadow-sm transition-all hover:shadow-md hover:border-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                <h2 className="text-2xl font-bold text-gray-900 group-hover:text-accent transition-colors">{c.title}</h2>
                {c.description && <p className="text-gray-700 mt-2 leading-relaxed">{c.description}</p>}
                <ul className="mt-4 space-y-1 text-sm text-gray-700" aria-label={`Stories in ${c.title}`}>
                  {c.stories.slice(0, 3).map((s) => (
                    <li key={s.id} className="truncate">
                      <span aria-hidden="true" className="text-accent">· </span>
                      {s.title}
                    </li>
                  ))}
                </ul>
                <p className="mt-auto pt-5 text-sm font-semibold text-accent">
                  {c.stories.length} {c.stories.length === 1 ? "story" : "stories"} <span aria-hidden="true">→</span>
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
