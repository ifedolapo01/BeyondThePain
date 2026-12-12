"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { REACTIONS, getMyReactions, toggleReaction, type MyReactions, type ReactionCounts, type ReactionId } from "@/lib/engagement";
import { useVisitor, VisitorUnavailableError } from "@/lib/visitor";

type Props = {
  storyId: string;
  initialCounts: ReactionCounts;
  /** Empathy/Strength reactions given before the current set existed. */
  legacyTotal: number;
};

export default function ReactionBar({ storyId, initialCounts, legacyTotal }: Props) {
  const { uid, ready } = useVisitor();
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState<MyReactions>({});
  const [pending, setPending] = useState<ReactionId | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Show which reactions this visitor already gave (only if they've reacted or saved before).
  useEffect(() => {
    if (!uid) return;
    getMyReactions(storyId, uid)
      .then(setMine)
      .catch((e) => console.error("Couldn't load your reactions:", e));
  }, [storyId, uid]);

  const toggle = async (id: ReactionId) => {
    if (pending) return;
    const on = !mine[id];
    setError(null);
    setPending(id);
    // Optimistic update, rolled back on failure.
    setMine((m) => ({ ...m, [id]: on }));
    setCounts((c) => ({ ...c, [id]: Math.max(0, c[id] + (on ? 1 : -1)) }));
    try {
      await toggleReaction(storyId, id, on);
    } catch (e) {
      console.error("Reaction failed:", e);
      setMine((m) => ({ ...m, [id]: !on }));
      setCounts((c) => ({ ...c, [id]: Math.max(0, c[id] + (on ? -1 : 1)) }));
      setError(e instanceof VisitorUnavailableError ? e.message : "Your reaction couldn't be saved. Please try again.");
    } finally {
      setPending(null);
    }
  };

  return (
    <section className="mt-12 pt-8 border-t border-gray-100" aria-labelledby="reactions-heading">
      <h2 id="reactions-heading" className="text-sm font-semibold text-gray-700 mb-1 uppercase tracking-wide">
        Let the author know this reached you
      </h2>
      <p className="text-sm text-gray-600 mb-4">Tap again to take a reaction back. No account needed.</p>
      <div className="flex flex-wrap gap-3">
        {REACTIONS.map((r) => {
          const active = Boolean(mine[r.id]);
          return (
            <motion.button
              key={r.id}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => toggle(r.id)}
              disabled={!ready || pending !== null}
              aria-pressed={active}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-full font-medium border min-h-11 transition-colors disabled:cursor-wait ${
                active ? "bg-accent/10 text-accent border-accent/30" : "bg-gray-50 text-gray-800 hover:bg-gray-100 border-gray-200"
              }`}
            >
              <motion.span aria-hidden="true" animate={active ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.3 }}>
                {r.emoji}
              </motion.span>
              <span>{r.label}</span>
              <span className="ml-1 text-sm px-2 py-0.5 rounded-full bg-white border border-gray-100 tabular-nums">
                {counts[r.id]}
                <span className="sr-only"> {counts[r.id] === 1 ? "person" : "people"}</span>
              </span>
            </motion.button>
          );
        })}
      </div>
      {legacyTotal > 0 && (
        <p className="text-sm text-gray-600 mt-3">
          Plus {legacyTotal} earlier {legacyTotal === 1 ? "reaction" : "reactions"} of empathy and strength.
        </p>
      )}
      <div aria-live="polite">{error && <p className="text-sm text-red-700 mt-3">{error}</p>}</div>
    </section>
  );
}
