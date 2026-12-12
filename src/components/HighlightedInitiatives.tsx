"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import InitiativeCard from "@/components/InitiativeCard";
import { fetchHighlightedInitiatives } from "@/lib/initiatives-client";
import { groupByTiming, todayIso, type Initiative, type Timing } from "@/lib/initiatives";

/**
 * Up to three awareness initiatives an admin chose to highlight, while they're
 * current or coming up. Shows nothing at all when there's nothing to highlight.
 */
export default function HighlightedInitiatives() {
  const [items, setItems] = useState<{ initiative: Initiative; timing: Timing }[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchHighlightedInitiatives()
      .then((all) => {
        if (cancelled) return;
        const g = groupByTiming(all, todayIso());
        setItems(
          [
            ...g.now.map((initiative) => ({ initiative, timing: "now" as const })),
            ...g.upcoming.map((initiative) => ({ initiative, timing: "upcoming" as const })),
            ...g.ongoing.map((initiative) => ({ initiative, timing: "ongoing" as const })),
          ].slice(0, 3)
        );
      })
      .catch((e) => console.error("Highlighted initiatives couldn't be loaded:", e)); // optional section
    return () => {
      cancelled = true;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <section aria-labelledby="awareness-heading" className="max-w-6xl mx-auto w-full px-4">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h2 id="awareness-heading" className="text-3xl font-bold text-gray-900">
            Awareness and events
          </h2>
          <p className="text-gray-700 mt-1">Ways to learn, take part and spread the word.</p>
        </div>
        <Link href="/awareness" className="text-accent font-semibold hover:underline">
          See all <span aria-hidden="true">→</span>
        </Link>
      </div>
      <ul className={`grid gap-6 ${items.length > 1 ? "sm:grid-cols-2" : ""} ${items.length > 2 ? "lg:grid-cols-3" : ""}`}>
        {items.map(({ initiative, timing }) => (
          <li key={initiative.id}>
            <InitiativeCard initiative={initiative} timing={timing} />
          </li>
        ))}
      </ul>
    </section>
  );
}
