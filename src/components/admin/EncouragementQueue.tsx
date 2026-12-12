"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { collection, doc, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { getDocsOnline } from "@/lib/firestore-read";
import { auth, db } from "@/lib/firebase";
import { syncOwnerStatus } from "@/lib/submissions";
import { formatDate } from "@/lib/stories";
import { contributorLabel } from "@/lib/taxonomy";
import { Segmented } from "@/components/admin/AdminNav";

type View = "pending" | "published" | "hidden";
type Decision = "approve" | "reject" | "archive";

interface Note {
  id: string;
  message: string;
  authorName: string | null;
  contributorType: string | null;
  status: string;
  moderationReason: string | null;
  createdAtMs: number | null;
}

const STATUSES: Record<View, string[]> = {
  pending: ["pending"],
  published: ["published"],
  hidden: ["rejected", "archived"],
};

const chip = "inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full border";

/** Admin review of notes for the encouragement wall. */
export default function EncouragementQueue({ onChanged }: { onChanged?: () => void }) {
  const fid = useId();
  const [view, setView] = useState<View>("pending");
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ id: string; decision: Decision } | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocsOnline(query(collection(db, "encouragement"), where("status", "in", STATUSES[view])));
      setNotes(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              message: x.message ?? "",
              authorName: x.authorName ?? null,
              contributorType: x.contributorType ?? null,
              status: x.status,
              moderationReason: x.moderationReason ?? null,
              createdAtMs: x.createdAt?.toMillis?.() ?? null,
            };
          })
          // Oldest first while waiting (first come, first served); newest first otherwise.
          .sort((a, b) => (view === "pending" ? 1 : -1) * ((a.createdAtMs ?? 0) - (b.createdAtMs ?? 0)))
      );
      setError(null);
    } catch (e) {
      console.error(e);
      setError("Notes couldn't be loaded.");
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const decide = async (note: Note, decision: Decision, why: string | null) => {
    setBusy(note.id);
    setError(null);
    try {
      const uid = auth.currentUser?.uid;
      const status = decision === "approve" ? "published" : decision === "reject" ? "rejected" : "archived";
      const ref = doc(db, "encouragement", note.id);
      const batch = writeBatch(db);
      batch.update(ref, { status, moderationReason: why, moderatedAt: serverTimestamp(), moderatedBy: uid });
      await syncOwnerStatus(batch, ref, status);
      batch.set(doc(collection(db, "moderationLog")), {
        action: decision,
        targetPath: `encouragement/${note.id}`,
        reason: why,
        adminUid: uid,
        at: serverTimestamp(),
      });
      await batch.commit();
      setAsking(null);
      setReason("");
      setNotes((list) => list.filter((n) => n.id !== note.id));
      onChanged?.();
    } catch (e) {
      console.error(e);
      setError("That didn't save. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <Segmented
          label="Which notes to show"
          value={view}
          onChange={(v) => {
            setAsking(null);
            setView(v);
          }}
          options={[
            { value: "pending", label: "Waiting for review" },
            { value: "published", label: "On the wall" },
            { value: "hidden", label: "Rejected & removed" },
          ]}
        />
      </div>

      <div aria-live="polite">{error && <p className="mb-4 text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">{error}</p>}</div>

      {loading ? (
        <p role="status" className="text-gray-600 py-10 text-center">
          Loading notes…
        </p>
      ) : notes.length === 0 ? (
        <p className="text-gray-700 py-10 text-center rounded-xl border border-dashed border-gray-300 bg-white">
          {view === "pending" ? "No notes waiting for review." : view === "published" ? "No notes on the wall yet." : "No rejected or removed notes."}
        </p>
      ) : (
        <ul className="space-y-4">
          {notes.map((n) => {
            const date = formatDate(n.createdAtMs);
            const isAsking = asking?.id === n.id;
            return (
              <li key={n.id}>
                <article className="p-5 rounded-xl border border-gray-200 bg-white">
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    {n.contributorType && <span className={`${chip} border-gray-200 text-gray-700`}>{contributorLabel(n.contributorType)}</span>}
                    {n.status !== "pending" && n.status !== "published" && (
                      <span className={`${chip} border-gray-300 text-gray-700 capitalize`}>{n.status}</span>
                    )}
                  </div>
                  <p className="font-serif text-lg text-gray-900 whitespace-pre-line">{n.message}</p>
                  <p className="mt-3 text-xs text-gray-600">
                    {n.authorName || "Anonymous"}
                    {date ? ` · ${date}` : ""} · ID {n.id}
                  </p>
                  {n.moderationReason && <p className="mt-2 text-sm text-gray-700">Reason (admins only): {n.moderationReason}</p>}

                  {isAsking ? (
                    <div className="mt-4 space-y-2">
                      <label htmlFor={`${fid}-reason`} className="block text-sm font-semibold text-gray-800">
                        {asking.decision === "reject" ? "Why isn't it being published?" : "Why is it being removed?"} (kept in the moderation log, only admins see it)
                      </label>
                      <textarea
                        id={`${fid}-reason`}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={2000}
                        className="w-full p-3 border border-gray-200 rounded-xl text-sm h-20"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => decide(n, asking.decision, reason.trim())}
                          disabled={!reason.trim() || busy === n.id}
                          className="px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-semibold disabled:opacity-50"
                        >
                          {busy === n.id ? "Saving…" : asking.decision === "reject" ? "Confirm rejection" : "Confirm removal"}
                        </button>
                        <button type="button" onClick={() => setAsking(null)} className="px-4 py-2 rounded-lg bg-gray-100 text-gray-800 text-sm font-semibold">
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {n.status !== "published" && (
                        <button
                          type="button"
                          onClick={() => decide(n, "approve", null)}
                          disabled={busy === n.id}
                          className="px-4 py-2 rounded-lg bg-green-700 text-white text-sm font-semibold hover:bg-green-800 disabled:opacity-50"
                        >
                          {n.status === "pending" ? "Approve" : "Publish"}
                        </button>
                      )}
                      {n.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => {
                            setReason("");
                            setAsking({ id: n.id, decision: "reject" });
                          }}
                          className="px-4 py-2 rounded-lg border border-gray-300 text-gray-800 text-sm font-semibold hover:border-gray-500"
                        >
                          Reject
                        </button>
                      )}
                      {n.status === "published" && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setReason("");
                              setAsking({ id: n.id, decision: "archive" });
                            }}
                            className="px-4 py-2 rounded-lg border border-gray-300 text-gray-800 text-sm font-semibold hover:border-gray-500"
                          >
                            Remove from wall
                          </button>
                          <Link href={`/encouragement#note-${n.id}`} target="_blank" className="px-4 py-2 text-sm font-semibold text-accent underline">
                            View on the wall
                          </Link>
                        </>
                      )}
                    </div>
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
