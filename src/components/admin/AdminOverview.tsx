"use client";

import { useEffect, useState } from "react";
import { collection, getCountFromServer, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";

export type OverviewTarget = "stories" | "resources" | "library" | "reports";

const CARDS: { key: OverviewTarget; label: string; collectionName: string; status: string }[] = [
  { key: "stories", label: "Stories to review", collectionName: "stories", status: "pending" },
  { key: "resources", label: "Tips to review", collectionName: "resources", status: "pending" },
  { key: "library", label: "Resource suggestions", collectionName: "resourceSuggestions", status: "pending" },
  { key: "reports", label: "Open reports", collectionName: "reports", status: "open" },
];

/** What's waiting, at a glance. Each card jumps to the queue that handles it. */
export default function AdminOverview({ refreshKey, onOpen }: { refreshKey: string; onOpen: (target: OverviewTarget) => void }) {
  const [counts, setCounts] = useState<Record<string, number | null>>({});

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      CARDS.map((c) =>
        getCountFromServer(query(collection(db, c.collectionName), where("status", "==", c.status)))
          .then((r) => [c.key, r.data().count] as const)
          .catch(() => [c.key, null] as const)
      )
    ).then((entries) => !cancelled && setCounts(Object.fromEntries(entries)));
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <nav aria-label="Moderation overview" className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
      {CARDS.map((c) => {
        const n = counts[c.key];
        const waiting = typeof n === "number" && n > 0;
        return (
          <button
            key={c.key}
            type="button"
            onClick={() => onOpen(c.key)}
            className={`text-left p-4 rounded-2xl border transition-colors ${
              waiting ? "bg-amber-50 border-amber-200 hover:border-amber-400" : "bg-white border-gray-100 hover:border-gray-300"
            }`}
          >
            <span className="block text-3xl font-black text-gray-900 tabular-nums">{n === undefined ? "…" : n === null ? "–" : n}</span>
            <span className="block text-sm font-semibold text-gray-700">{c.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
