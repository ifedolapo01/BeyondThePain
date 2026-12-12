"use client";

import { useEffect, useState } from "react";
import { collection, getCountFromServer, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";

export type AdminSection = "stories" | "resources" | "encouragement" | "reports" | "library" | "collections" | "awareness" | "topics" | "prompts" | "log" | "insights";

export const SECTION_INFO: Record<AdminSection, { label: string; title: string; description: string }> = {
  stories: { label: "Stories", title: "Stories", description: "Review new stories, and manage published stories and their comments." },
  resources: { label: "Community tips", title: "Community tips", description: "Personal tips from members. Each one is reviewed before it appears." },
  encouragement: {
    label: "Encouragement",
    title: "Encouragement wall",
    description: "Short notes for the encouragement wall. Each one is read before it appears; the words can't be edited, only approved or not.",
  },
  reports: { label: "Reports", title: "Reports from readers", description: "Stories, comments and notes readers have flagged. Reporters stay anonymous." },
  library: {
    label: "Library",
    title: "Resource library",
    description: "Curated resources with a named source, and community suggestions waiting for a decision.",
  },
  collections: {
    label: "Collections",
    title: "Story collections",
    description: "Curated groups of published stories around shared experiences. Readers see published collections with at least one story.",
  },
  awareness: {
    label: "Awareness",
    title: "Awareness and events",
    description: "Campaigns, community events, awareness days, educational initiatives and partnerships shown on the Awareness page.",
  },
  topics: {
    label: "Topics",
    title: "Story topics",
    description: "Contributors pick a topic when sharing; readers filter by it. Turning one off keeps it on existing stories.",
  },
  prompts: {
    label: "Prompts",
    title: "Writing prompts",
    description: "The homepage shows one active prompt a day; contributors can answer any active prompt.",
  },
  log: { label: "Log", title: "Moderation log", description: "Every decision, newest first. Entries can't be edited or deleted." },
  insights: { label: "Insights", title: "Insights", description: "Numbers for planning moderation and content. None of this is public." },
};

const GROUPS: { label: string; items: AdminSection[] }[] = [
  { label: "Review", items: ["stories", "resources", "encouragement", "reports"] },
  { label: "Content", items: ["library", "collections", "awareness", "topics", "prompts"] },
  { label: "Records", items: ["log", "insights"] },
];

/** Sections with a queue, and the query that counts what's waiting in it. */
const COUNTED: Partial<Record<AdminSection, { collectionName: string; status: string }>> = {
  stories: { collectionName: "stories", status: "pending" },
  resources: { collectionName: "resources", status: "pending" },
  encouragement: { collectionName: "encouragement", status: "pending" },
  reports: { collectionName: "reports", status: "open" },
  library: { collectionName: "resourceSuggestions", status: "pending" },
};

const COUNT_LABEL: Partial<Record<AdminSection, string>> = {
  stories: "waiting for review",
  resources: "waiting for review",
  encouragement: "waiting for review",
  reports: "open",
  library: "suggestions waiting",
};

export function useAdminCounts(refreshKey: string) {
  const [counts, setCounts] = useState<Partial<Record<AdminSection, number>>>({});
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      Object.entries(COUNTED).map(([key, c]) =>
        getCountFromServer(query(collection(db, c!.collectionName), where("status", "==", c!.status)))
          .then((r) => [key, r.data().count] as const)
          .catch(() => [key, undefined] as const)
      )
    ).then((entries) => !cancelled && setCounts(Object.fromEntries(entries)));
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);
  return counts;
}

function Badge({ n, section }: { n?: number; section: AdminSection }) {
  if (!n) return null;
  return (
    <span className="ml-auto min-w-6 px-1.5 py-0.5 rounded-full bg-accent text-white text-xs font-semibold text-center tabular-nums">
      {n}
      <span className="sr-only"> {COUNT_LABEL[section]}</span>
    </span>
  );
}

/** Sidebar on large screens; a scrollable row of sections on small ones. */
export default function AdminNav({
  active,
  counts,
  onSelect,
}: {
  active: AdminSection;
  counts: Partial<Record<AdminSection, number>>;
  onSelect: (s: AdminSection) => void;
}) {
  return (
    <>
      <nav aria-label="Admin sections" className="hidden lg:block w-56 shrink-0">
        <div className="sticky top-32 space-y-6">
          {GROUPS.map((g) => (
            <div key={g.label}>
              <p className="px-3 mb-1 text-xs font-semibold text-gray-500">{g.label}</p>
              <ul className="space-y-0.5">
                {g.items.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => onSelect(s)}
                      aria-current={active === s ? "page" : undefined}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                        active === s ? "bg-white text-gray-900 font-semibold shadow-sm border border-gray-200" : "text-gray-700 hover:bg-white/70 border border-transparent"
                      }`}
                    >
                      {SECTION_INFO[s].label}
                      <Badge n={counts[s]} section={s} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <nav aria-label="Admin sections" className="lg:hidden -mx-4 px-4 mb-6 overflow-x-auto relative">
        <ul className="flex gap-2 w-max">
          {GROUPS.flatMap((g) => g.items).map((s) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => onSelect(s)}
                aria-current={active === s ? "page" : undefined}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-full text-sm whitespace-nowrap border transition-colors ${
                  active === s ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-800 border-gray-200"
                }`}
              >
                {SECTION_INFO[s].label}
                {!!counts[s] && (
                  <span className={`px-1.5 rounded-full text-xs font-semibold tabular-nums ${active === s ? "bg-white text-gray-900" : "bg-accent text-white"}`}>
                    {counts[s]}
                    <span className="sr-only"> {COUNT_LABEL[s]}</span>
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

/** Two to four mutually exclusive filters, as one segmented control. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap p-1 bg-gray-100 rounded-xl">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`px-3.5 py-1.5 rounded-lg text-sm transition-colors ${
            value === o.value ? "bg-white text-gray-900 font-semibold shadow-sm" : "text-gray-700 hover:text-gray-900"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
