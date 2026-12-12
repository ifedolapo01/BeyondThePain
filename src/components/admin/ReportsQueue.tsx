"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { getDocsOnline, getDocOnline } from "@/lib/firestore-read";
import { auth, db } from "@/lib/firebase";
import { reportReasonLabel } from "@/lib/reports";
import { syncOwnerStatus } from "@/lib/submissions";

interface Report {
  id: string;
  targetPath: string;
  reason: string;
  details: string | null;
  status: "open" | "resolved" | "dismissed";
  createdAtMs: number | null;
}

interface Target {
  exists: boolean;
  status: string;
  title?: string;
  text?: string;
  authorName?: string;
}

interface Group {
  targetPath: string;
  reports: Report[];
  target: Target;
}

const isComment = (path: string) => path.includes("/comments/");
const isNote = (path: string) => path.startsWith("encouragement/");
const kindLabel = (path: string) => (isNote(path) ? "Encouragement note" : isComment(path) ? "Comment" : "Story");
/** Lower-case noun for buttons: "Remove note", "Remove comment", "Remove story". */
const kindNoun = (path: string) => (isNote(path) ? "note" : isComment(path) ? "comment" : "story");
/** Where the reported item can be seen on the site. */
const publicHref = (path: string) => {
  const [, id] = path.split("/");
  if (isNote(path)) return `/encouragement#note-${id}`;
  return `/stories/${id}${isComment(path) ? "#comments" : ""}`;
};

/** Reader reports, grouped by the story or comment they're about. */
export default function ReportsQueue({ onChanged }: { onChanged?: () => void }) {
  const fid = useId();
  const [groups, setGroups] = useState<Group[]>([]);
  const [closedCount, setClosedCount] = useState(0);
  const [showClosed, setShowClosed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocsOnline(collection(db, "reports"));
      const reports: Report[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          targetPath: x.targetPath,
          reason: x.reason,
          details: x.details ?? null,
          status: x.status,
          createdAtMs: x.createdAt?.toMillis?.() ?? null,
        };
      });
      setClosedCount(reports.filter((r) => r.status !== "open").length);
      const shown = reports.filter((r) => showClosed || r.status === "open");
      const byTarget = new Map<string, Report[]>();
      shown.forEach((r) => byTarget.set(r.targetPath, [...(byTarget.get(r.targetPath) ?? []), r]));
      const built = await Promise.all(
        [...byTarget.entries()].map(async ([targetPath, list]) => {
          const t = await getDocOnline(doc(db, targetPath)).catch(() => null);
          const x = t?.exists() ? t.data() : null;
          return {
            targetPath,
            reports: list.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)),
            target: x
              ? {
                  exists: true,
                  status: (x.status as string) ?? "published",
                  title: x.title as string | undefined,
                  text: (x.content ?? x.message ?? x.story ?? x.snippet) as string | undefined,
                  authorName: x.authorName as string | undefined,
                }
              : { exists: false, status: "missing" },
          };
        })
      );
      // Most-reported first, then newest.
      built.sort(
        (a, b) =>
          b.reports.filter((r) => r.status === "open").length - a.reports.filter((r) => r.status === "open").length ||
          (b.reports[0]?.createdAtMs ?? 0) - (a.reports[0]?.createdAtMs ?? 0)
      );
      setGroups(built);
      setError(null);
    } catch (e) {
      console.error(e);
      setError("Reports couldn't be loaded.");
    } finally {
      setLoading(false);
    }
  }, [showClosed]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const close = async (group: Group, outcome: "resolved" | "dismissed", removeReason?: string) => {
    setBusy(group.targetPath);
    setError(null);
    try {
      const uid = auth.currentUser?.uid;
      const targetRef = doc(db, group.targetPath);
      const batch = writeBatch(db);
      if (removeReason) {
        batch.update(targetRef, {
          status: "archived",
          moderationReason: removeReason,
          moderatedAt: serverTimestamp(),
          moderatedBy: uid,
        });
        if (!isComment(group.targetPath)) await syncOwnerStatus(batch, targetRef, "archived");
        batch.set(doc(collection(db, "moderationLog")), {
          action: "archive",
          targetPath: group.targetPath,
          reason: removeReason,
          adminUid: uid,
          at: serverTimestamp(),
        });
      }
      const open = group.reports.filter((r) => r.status === "open");
      open.forEach((r) => batch.update(doc(db, "reports", r.id), { status: outcome, reviewedAt: serverTimestamp(), reviewedBy: uid }));
      batch.set(doc(collection(db, "moderationLog")), {
        action: outcome === "resolved" ? "resolve" : "dismiss",
        targetPath: group.targetPath,
        reason: `${open.length} report${open.length === 1 ? "" : "s"}`,
        adminUid: uid,
        at: serverTimestamp(),
      });
      await batch.commit();
      setRemoving(null);
      setReason("");
      await load();
      onChanged?.();
    } catch (e) {
      console.error(e);
      setError("That didn't work. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <p className="py-16 text-center text-gray-600">Loading reports…</p>;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <label className="inline-flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
          Include closed reports ({closedCount})
        </label>
      </div>

      <div aria-live="polite">{error && <p className="p-4 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">{error}</p>}</div>

      {groups.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 py-16 text-center">
          <p className="text-lg font-bold text-gray-900">No open reports</p>
          <p className="text-sm text-gray-600">Nothing needs your attention here.</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {groups.map((g) => {
            const open = g.reports.filter((r) => r.status === "open");
            const live = g.target.exists && g.target.status === "published";
            return (
              <li key={g.targetPath} className="bg-white rounded-xl border border-gray-200 p-6">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wide px-2 py-1 bg-gray-100 text-gray-700 rounded-md">
                    {kindLabel(g.targetPath)}
                  </span>
                  {open.length > 0 && (
                    <span className="text-xs font-bold px-2 py-1 bg-red-50 text-red-700 rounded-md">
                      {open.length} open report{open.length === 1 ? "" : "s"}
                    </span>
                  )}
                  {!live && (
                    <span className="text-xs font-bold px-2 py-1 bg-gray-100 text-gray-700 rounded-md">
                      {g.target.exists ? `Already ${g.target.status}` : "Deleted"}
                    </span>
                  )}
                  <Link href={publicHref(g.targetPath)} target="_blank" className="text-xs font-semibold text-accent underline">
                    {isNote(g.targetPath) ? "View on the wall" : "Open story"}
                  </Link>
                </div>
                {g.target.title && <p className="font-bold text-gray-900">{g.target.title}</p>}
                {g.target.text && <p className="text-sm text-gray-700 line-clamp-4 whitespace-pre-line">{g.target.text}</p>}
                {g.target.authorName && <p className="text-xs text-gray-600 mt-1">by {g.target.authorName}</p>}

                <ul className="mt-4 space-y-2">
                  {g.reports.map((r) => (
                    <li key={r.id} className="text-sm p-3 rounded-xl bg-gray-50 border border-gray-100">
                      <span className="font-semibold text-gray-900">{reportReasonLabel(r.reason)}</span>
                      {r.status !== "open" && <span className="text-xs text-gray-600"> ({r.status})</span>}
                      {r.details && <p className="text-gray-700">&ldquo;{r.details}&rdquo;</p>}
                      {r.createdAtMs && <p className="text-xs text-gray-600">{new Date(r.createdAtMs).toLocaleString()}</p>}
                    </li>
                  ))}
                </ul>

                {open.length > 0 &&
                  (removing === g.targetPath ? (
                    <div className="mt-4 space-y-2">
                      <div>
                        <label htmlFor={`${fid}-1`} className="block text-sm font-semibold text-gray-800">
                        Reason for removal (kept in the moderation log, only admins see it)
                        </label>
                        <textarea id={`${fid}-1`}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          maxLength={2000}
                          className="mt-1 w-full p-3 border border-gray-200 rounded-xl text-sm h-20"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => close(g, "resolved", reason.trim())}
                          disabled={!reason.trim() || busy === g.targetPath}
                          className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-50"
                        >
                          {busy === g.targetPath ? "Saving…" : "Confirm removal"}
                        </button>
                        <button onClick={() => setRemoving(null)} className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold">
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {live ? (
                        <button
                          onClick={() => {
                            setRemoving(g.targetPath);
                            setReason("");
                          }}
                          disabled={busy === g.targetPath}
                          className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Remove {kindNoun(g.targetPath)}
                        </button>
                      ) : (
                        <button
                          onClick={() => close(g, "resolved")}
                          disabled={busy === g.targetPath}
                          className="px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Close reports
                        </button>
                      )}
                      {live && (
                        <button
                          onClick={() => close(g, "dismissed")}
                          disabled={busy === g.targetPath}
                          className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold disabled:opacity-50"
                        >
                          Keep it (dismiss)
                        </button>
                      )}
                    </div>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
