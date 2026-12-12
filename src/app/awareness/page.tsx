import type { Metadata } from "next";
import Link from "next/link";

import InitiativeCard from "@/components/InitiativeCard";
import { getPublishedInitiatives } from "@/lib/initiatives-server";
import { groupByTiming, INITIATIVE_KINDS, isInitiativeKind, todayIso, type Initiative, type Timing } from "@/lib/initiatives";
import { SITE } from "@/lib/site";

// Rendered per request so "happening now" and "past" are always worked out from
// today's date; the list underneath is cached for a minute.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Awareness and events · ${SITE.name}`,
  description: "Sickle cell awareness campaigns, community events, awareness days, educational initiatives and partnerships.",
  alternates: { canonical: "/awareness" },
};

const PAST_LIMIT = 24;

const SECTIONS: { timing: Timing; title: string; blurb?: string }[] = [
  { timing: "now", title: "Happening now" },
  { timing: "upcoming", title: "Coming up" },
  { timing: "ongoing", title: "Ongoing", blurb: "Campaigns and partnerships without fixed dates." },
  { timing: "past", title: "Past" },
];

type Props = { searchParams: Promise<{ kind?: string | string[] }> };

export default async function AwarenessPage({ searchParams }: Props) {
  const { kind: rawKind } = await searchParams;
  const kind = typeof rawKind === "string" && isInitiativeKind(rawKind) ? rawKind : null;

  const all = await getPublishedInitiatives();
  const shown = kind ? all.filter((i) => i.kind === kind) : all;
  const groups = groupByTiming<Initiative>(shown, todayIso());
  const pastHidden = Math.max(0, groups.past.length - PAST_LIMIT);
  groups.past = groups.past.slice(0, PAST_LIMIT);
  const kindInfo = INITIATIVE_KINDS.find((k) => k.id === kind);

  return (
    <div className="max-w-6xl mx-auto px-4 pt-8">
      <header className="max-w-2xl mx-auto text-center mb-10">
        <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-4">
          Awareness <span className="text-accent">and events</span>
        </h1>
        <p className="text-lg text-gray-700 leading-relaxed">
          Campaigns, community events, awareness days, education and partnerships that help more people understand
          sickle cell.
        </p>
      </header>

      {all.length > 0 && (
        <nav aria-label="Filter by type" className="mb-10">
          <ul className="flex flex-wrap justify-center gap-2">
            {[{ id: null, plural: "All" }, ...INITIATIVE_KINDS].map((k) => {
              const active = k.id === kind;
              return (
                <li key={k.id ?? "all"}>
                  <Link
                    href={k.id ? `/awareness?kind=${k.id}` : "/awareness"}
                    aria-current={active ? "page" : undefined}
                    className={`inline-block px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${
                      active ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-800 border-gray-200 hover:border-gray-400"
                    }`}
                  >
                    {k.plural}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      {all.length === 0 ? (
        <div className="max-w-2xl mx-auto text-center py-16 px-6 rounded-2xl border border-dashed border-gray-300 bg-white">
          <p className="text-xl font-semibold text-gray-900">Nothing listed yet</p>
          <p className="text-gray-700 mt-2">
            Campaigns, events and awareness days will appear here as our team adds them.
          </p>
        </div>
      ) : shown.length === 0 ? (
        <div className="max-w-2xl mx-auto text-center py-12 px-6 rounded-2xl border border-dashed border-gray-300 bg-white">
          <p className="text-lg font-semibold text-gray-900">No {kindInfo?.plural.toLowerCase()} listed right now</p>
          <Link href="/awareness" className="inline-block mt-4 text-accent font-semibold hover:underline">
            See everything
          </Link>
        </div>
      ) : (
        <div className="space-y-14">
          {SECTIONS.filter((s) => groups[s.timing].length > 0).map((s) => (
            <section key={s.timing} aria-labelledby={`section-${s.timing}`}>
              <h2 id={`section-${s.timing}`} className="text-2xl font-bold text-gray-900">
                {s.title}
              </h2>
              {s.blurb && <p className="text-gray-700 mt-1">{s.blurb}</p>}
              <ul className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {groups[s.timing].map((i) => (
                  <li key={i.id}>
                    <InitiativeCard initiative={i} timing={s.timing} />
                  </li>
                ))}
              </ul>
              {s.timing === "past" && pastHidden > 0 && (
                <p className="mt-4 text-sm text-gray-600">Showing the {PAST_LIMIT} most recent. Older entries aren&apos;t listed.</p>
              )}
            </section>
          ))}
        </div>
      )}

      {SITE.contactEmail && (
        <aside className="max-w-2xl mx-auto mt-16 p-6 rounded-2xl bg-gray-50 border border-gray-200 text-center">
          <p className="font-semibold text-gray-900">Running an event or campaign, or want to partner with us?</p>
          <p className="text-gray-700 mt-1">
            Email{" "}
            <a href={`mailto:${SITE.contactEmail}`} className="font-semibold text-accent underline">
              {SITE.contactEmail}
            </a>{" "}
            with the details. Our team reviews everything before it&apos;s listed.
          </p>
        </aside>
      )}
    </div>
  );
}
