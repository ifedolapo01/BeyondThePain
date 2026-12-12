import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import StoryCard from "@/components/StoryCard";
import { getCollectionPage } from "@/lib/collections-server";
import { SITE } from "@/lib/site";

// Read fresh on every request: an archived story or unpublished collection
// disappears on the next view.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getCollectionPage(slug);
  if (!page) return { title: `Collection not available · ${SITE.name}`, robots: { index: false, follow: true } };
  const { collection } = page;
  const description = collection.description || `Stories from the ${SITE.name} community: ${collection.title}.`;
  return {
    title: `${collection.title} · ${SITE.name}`,
    description,
    alternates: { canonical: `/collections/${slug}` },
    openGraph: { title: collection.title, description, url: `/collections/${slug}`, siteName: SITE.name, locale: "en_GB" },
  };
}

export default async function CollectionPage({ params }: Props) {
  const { slug } = await params;
  const page = await getCollectionPage(slug);
  if (!page) notFound();
  const { collection, stories } = page;

  return (
    <div className="max-w-6xl mx-auto px-4 pt-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm">
        <Link href="/collections" className="text-accent font-semibold hover:underline">
          <span aria-hidden="true">← </span>All collections
        </Link>
      </nav>
      <header className="max-w-3xl mb-10">
        <p className="text-sm font-semibold uppercase tracking-wider text-secondary mb-2">Collection</p>
        <h1 className="text-4xl font-black tracking-tight text-gray-900">{collection.title}</h1>
        {collection.description && <p className="text-lg text-gray-700 leading-relaxed mt-4">{collection.description}</p>}
        <p className="text-sm text-gray-600 mt-4">
          {stories.length} {stories.length === 1 ? "story" : "stories"}
        </p>
      </header>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {stories.map((s) => (
          <li key={s.id}>
            <StoryCard story={s} />
          </li>
        ))}
      </ul>
    </div>
  );
}
