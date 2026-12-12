import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getPublicInitiative } from "@/lib/initiatives-server";
import { formatDateRange, kindLabel, timingOf, todayIso } from "@/lib/initiatives";
import { SITE } from "@/lib/site";

// Read fresh on every request, so an unpublished or deleted listing disappears straight away.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const i = await getPublicInitiative(id);
  if (!i) return { title: `Not available · ${SITE.name}`, robots: { index: false, follow: true } };
  const dates = formatDateRange(i.startDate, i.endDate);
  const description = dates ? `${dates}. ${i.summary}` : i.summary;
  return {
    title: `${i.title} · ${SITE.name}`,
    description,
    alternates: { canonical: `/awareness/${id}` },
    openGraph: { title: i.title, description, url: `/awareness/${id}`, siteName: SITE.name, locale: "en_GB" },
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default async function InitiativePage({ params }: Props) {
  const { id } = await params;
  const i = await getPublicInitiative(id);
  if (!i) notFound();

  const timing = timingOf(i, todayIso());
  const dates = formatDateRange(i.startDate, i.endDate);
  const paragraphs = i.details
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const facts: { label: string; value: string }[] = [
    ...(dates ? [{ label: timing === "past" ? "When it took place" : "When", value: i.timeNote ? `${dates} · ${i.timeNote}` : dates }] : []),
    ...(i.location ? [{ label: "Where", value: i.location }] : []),
    ...(i.organiser ? [{ label: "Organised by", value: i.organiser }] : []),
  ];

  return (
    <div className="px-4">
      <article className="max-w-3xl mx-auto bg-white px-5 py-8 sm:px-10 md:px-14 md:py-12 rounded-3xl border border-gray-100 shadow-sm mt-4">
        <Link href="/awareness" className="inline-block text-sm text-gray-700 hover:text-accent font-medium mb-8">
          <span aria-hidden="true">← </span>Awareness and events
        </Link>
        <p className="text-sm font-semibold uppercase tracking-wider text-secondary-hover mb-2">
          {kindLabel(i.kind)}
          {timing === "now" && " · Happening now"}
          {timing === "past" && " · Past"}
        </p>
        <h1 className="text-3xl md:text-4xl font-black tracking-tight text-gray-900 leading-tight">{i.title}</h1>
        <p className="text-lg text-gray-700 leading-relaxed mt-4">{i.summary}</p>

        {facts.length > 0 && (
          <dl className="mt-8 grid gap-4 sm:grid-cols-2 p-5 rounded-2xl bg-gray-50 border border-gray-100">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="text-xs font-semibold uppercase tracking-wider text-gray-600">{f.label}</dt>
                <dd className="mt-1 font-medium text-gray-900">{f.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {paragraphs.length > 0 && (
          <div className="mt-8 space-y-5 text-gray-800 leading-relaxed">
            {paragraphs.map((p, n) => (
              <p key={n} className="whitespace-pre-line">
                {p}
              </p>
            ))}
          </div>
        )}

        {(i.link || (dates && timing !== "past")) && (
          <div className="mt-10 flex flex-wrap gap-3">
            {i.link && (
              <a
                href={i.link}
                rel="noopener noreferrer"
                className="inline-flex items-center px-6 py-3 rounded-full bg-accent text-white font-semibold hover:bg-accent-hover"
              >
                More information
                <span className="sr-only"> on {hostOf(i.link)}</span>
                <span aria-hidden="true" className="ml-2 text-white/80 text-sm font-normal">({hostOf(i.link)})</span>
              </a>
            )}
            {dates && timing !== "past" && (
              <a
                href={`/awareness/${i.id}/calendar`}
                download
                className="inline-flex items-center px-6 py-3 rounded-full border border-gray-300 text-gray-800 font-semibold hover:border-gray-500"
              >
                Add to calendar
              </a>
            )}
          </div>
        )}

        <p className="mt-10 pt-6 border-t border-gray-100 text-sm text-gray-600">
          Listed by the {SITE.name} team. Details can change, so check with the organiser before you travel.
        </p>
      </article>
    </div>
  );
}
