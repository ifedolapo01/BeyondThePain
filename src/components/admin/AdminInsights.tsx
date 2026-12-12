"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { effectiveStatus } from "@/lib/moderation";
import { CONTRIBUTOR_TYPES, contributorTypeOf } from "@/lib/taxonomy";
import { REACTIONS, legacyReactionTotal, readReactionCounts } from "@/lib/engagement";
import { LIBRARY_CATEGORIES } from "@/lib/library";
import { fetchTopics } from "@/lib/stories";

type Row = { label: string; value: number };

/**
 * One measure per chart, drawn as a table: the label and number are text (so it
 * reads without colour or sight), and the bar is decoration beside them.
 */
function BarTable({ title, caption, rows, unit }: { title: string; caption?: string; rows: Row[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((a, r) => a + r.value, 0);
  return (
    <section className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6">
      <h3 className="font-bold text-gray-900">{title}</h3>
      {caption && <p className="text-xs text-gray-600 mb-3">{caption}</p>}
      {total === 0 ? (
        <p className="text-sm text-gray-600 py-4">Nothing to show yet.</p>
      ) : (
        <table className="w-full text-sm mt-2">
          <thead className="sr-only">
            <tr>
              <th scope="col">Item</th>
              <th scope="col">{unit}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} title={`${r.label}: ${r.value} ${unit}`} className="group">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal text-gray-800 w-2/5 align-middle">
                  {r.label}
                </th>
                <td className="py-1.5 align-middle">
                  <div className="flex items-center gap-2">
                    <div aria-hidden="true" className="flex-1 h-2.5">
                      {r.value > 0 && (
                        <div
                          className="h-full rounded-r bg-secondary group-hover:bg-secondary/80"
                          style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }}
                        />
                      )}
                    </div>
                    <span className="w-10 text-right tabular-nums text-gray-900">{r.value}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

interface Data {
  storiesByMonth: Row[];
  tipsByMonth: Row[];
  storyOutcomes: Row[];
  reactionsByType: Row[];
  topStories: { id: string; title: string; total: number }[];
  byPerspective: Row[];
  byTopic: Row[];
  libraryByCategory: Row[];
  tipsByCategory: Row[];
}

const MONTHS = 12;

function lastMonths(now = new Date()) {
  return Array.from({ length: MONTHS }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (MONTHS - 1 - i), 1);
    return { key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString(undefined, { month: "short", year: "numeric" }) };
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function countByMonth(docs: any[]): Row[] {
  const months = lastMonths();
  const counts = new Map(months.map((m) => [m.key, 0]));
  docs.forEach((d) => {
    const ms = d.createdAt?.toMillis?.();
    if (!ms) return;
    const dt = new Date(ms);
    const key = `${dt.getFullYear()}-${dt.getMonth()}`;
    if (counts.has(key)) counts.set(key, counts.get(key)! + 1);
  });
  return months.map((m) => ({ label: m.label, value: counts.get(m.key)! }));
}

function countBy<T>(items: T[], keyOf: (t: T) => string | null | undefined, labels: { id: string; label: string }[]): Row[] {
  const counts = new Map<string, number>();
  items.forEach((i) => {
    const k = keyOf(i);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  });
  return labels.map((l) => ({ label: l.label, value: counts.get(l.id) ?? 0 }));
}

/** Basic, admin-only numbers. Nothing here is shown publicly. */
export default function AdminInsights() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [storiesSnap, tipsSnap, librarySnap, topics] = await Promise.all([
          getDocs(collection(db, "stories")),
          getDocs(collection(db, "resources")),
          getDocs(collection(db, "library")),
          fetchTopics({ activeOnly: false }).catch(() => []),
        ]);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const stories: Record<string, any>[] = storiesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const tips = tipsSnap.docs.map((d) => d.data());
        const published = stories.filter((s) => effectiveStatus(s) === "published");

        const reactionTotals: Row[] = REACTIONS.map((r) => ({
          label: r.label,
          value: published.reduce((a, s) => a + (readReactionCounts(s)[r.id] || 0), 0),
        }));
        reactionTotals.push({ label: "Older Empathy/Strength", value: published.reduce((a, s) => a + legacyReactionTotal(s), 0) });

        setData({
          storiesByMonth: countByMonth(stories),
          tipsByMonth: countByMonth(tips),
          storyOutcomes: countBy(stories, (s) => effectiveStatus(s), [
            { id: "pending", label: "Waiting for review" },
            { id: "published", label: "Published" },
            { id: "rejected", label: "Rejected" },
            { id: "archived", label: "Archived" },
          ]),
          reactionsByType: reactionTotals,
          topStories: published
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            .map((s: any) => ({ id: s.id, title: s.title ?? "Untitled", total: (s.reactionTotal || 0) + legacyReactionTotal(s) }))
            .filter((s) => s.total > 0)
            .sort((a, b) => b.total - a.total)
            .slice(0, 10),
          byPerspective: countBy(published, (s) => contributorTypeOf(s), CONTRIBUTOR_TYPES.map((t) => ({ id: t.id, label: t.label }))),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          byTopic: [...countBy(published, (s: any) => s.topic, topics.map((t) => ({ id: t.id, label: t.name }))),
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            { label: "No topic", value: published.filter((s: any) => !s.topic).length }],
          libraryByCategory: countBy(
            librarySnap.docs.map((d) => d.data()).filter((d) => d.status === "published"),
            (d) => d.category,
            LIBRARY_CATEGORIES.map((c) => ({ id: c.id, label: c.label }))
          ),
          tipsByCategory: countBy(
            tips.filter((t) => effectiveStatus(t) === "published"),
            (t) => t.category,
            ["General", "Treatment", "Lifestyle", "Hospital"].map((c) => ({ id: c, label: c }))
          ),
        });
      } catch (e) {
        console.error(e);
        setError(true);
      }
    })();
  }, []);

  if (error) return <p role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-100 text-sm text-red-700">Insights couldn&apos;t be loaded.</p>;
  if (!data) return <p className="py-16 text-center text-gray-600">Working out the numbers…</p>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-gray-900">Insights</h2>
        <p className="text-sm text-gray-600">
          For moderators only. These numbers help plan moderation and content; none of them are shown on the public site.
        </p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BarTable title="Stories submitted" caption="Last 12 months, all statuses" rows={data.storiesByMonth} unit="stories" />
        <BarTable title="Community tips submitted" caption="Last 12 months, all statuses" rows={data.tipsByMonth} unit="tips" />
        <BarTable title="Where stories are" caption="All time" rows={data.storyOutcomes} unit="stories" />
        <BarTable title="Reactions by type" caption="On published stories" rows={data.reactionsByType} unit="reactions" />
        <BarTable title="Published stories by perspective" rows={data.byPerspective} unit="stories" />
        <BarTable title="Published stories by topic" rows={data.byTopic} unit="stories" />
        <BarTable title="Library entries by category" caption="Published entries" rows={data.libraryByCategory} unit="entries" />
        <BarTable title="Community tips by category" caption="Published tips" rows={data.tipsByCategory} unit="tips" />
      </div>
      <section className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6">
        <h3 className="font-bold text-gray-900">Stories with the most reactions</h3>
        <p className="text-xs text-gray-600 mb-3">Useful when choosing community highlights. Not shown publicly.</p>
        {data.topStories.length === 0 ? (
          <p className="text-sm text-gray-600">No reactions yet.</p>
        ) : (
          <ol className="space-y-1 text-sm list-decimal pl-5">
            {data.topStories.map((s) => (
              <li key={s.id}>
                <Link href={`/stories/${s.id}`} target="_blank" className="text-gray-900 hover:text-accent underline-offset-2 hover:underline">
                  {s.title}
                </Link>{" "}
                <span className="text-gray-600 tabular-nums">· {s.total}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
