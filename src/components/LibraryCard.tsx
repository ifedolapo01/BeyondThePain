import Link from "next/link";
import BookmarkButton from "@/components/BookmarkButton";
import { audienceLabel, categoryLabel, formatDay, hostOf, natureOf, typeLabel, type LibraryItem } from "@/lib/library";

/** Badge that tells readers what kind of information an entry is. */
export function NatureBadge({ nature }: { nature: string }) {
  const n = natureOf(nature);
  const tone =
    n.id === "clinical"
      ? "bg-sky-50 text-sky-900 border-sky-200"
      : n.id === "support"
        ? "bg-violet-50 text-violet-900 border-violet-200"
        : "bg-secondary/5 text-gray-900 border-secondary/30";
  return <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${tone}`}>{n.label}</span>;
}

export default function LibraryCard({ item }: { item: LibraryItem }) {
  const reviewed = formatDay(item.lastReviewedOn);
  return (
    <article className="h-full flex flex-col bg-white border border-gray-100 p-6 rounded-2xl shadow-sm hover:shadow-md hover:border-secondary/30 transition-all">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <NatureBadge nature={item.nature} />
        <span className="text-xs font-medium text-gray-700 bg-gray-100 px-2.5 py-1 rounded-full">{typeLabel(item.type)}</span>
        {item.featured && (
          <span className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">Featured</span>
        )}
      </div>
      <p className="text-xs font-semibold uppercase tracking-wide text-secondary mb-1">{categoryLabel(item.category)}</p>
      <h3 className="font-bold text-lg text-gray-900 mb-2">
        <Link href={`/resources/${item.id}`} className="hover:text-secondary focus-visible:underline">
          {item.title}
        </Link>
      </h3>
      <p className="text-sm text-gray-700 leading-relaxed line-clamp-3 flex-grow">{item.description}</p>
      <p className="mt-4 text-sm text-gray-800">
        <span className="font-semibold">{item.source}</span>
        <span className="text-gray-600"> · {hostOf(item.url)}</span>
      </p>
      <p className="mt-1 text-xs text-gray-600">
        For: {item.audiences.map(audienceLabel).join(", ")}
        {reviewed ? ` · Last reviewed ${reviewed}` : ""}
      </p>
      <div className="mt-4">
        <BookmarkButton kind="library" targetId={item.id} title={item.title} compact />
      </div>
    </article>
  );
}
