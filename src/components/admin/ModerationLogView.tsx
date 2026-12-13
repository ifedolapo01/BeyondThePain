"use client";

import { useCallback, useEffect, useId, useState } from "react";
import Link from "next/link";
import { collection, limit, orderBy, query } from "firebase/firestore";
import { getDocsOnline } from "@/lib/firestore-read";
import { auth, db } from "@/lib/firebase";

interface Entry {
  id: string;
  action: string;
  targetPath: string;
  reason: string | null;
  adminUid: string;
  atMs: number | null;
}

const ACTION_LABEL: Record<string, string> = {
  approve: "Approved",
  reject: "Rejected",
  archive: "Archived",
  backfill: "Backfilled statuses",
  feature: "Featured",
  unfeature: "Unfeatured",
  edit: "Edited",
  resolve: "Resolved reports",
  dismiss: "Dismissed reports",
  create: "Created",
  delete: "Deleted",
};

const PAGE = 100;

/** Where a logged target can be viewed, when it's public. */
function linkFor(path: string): string | null {
  const parts = path.split("/");
  if (parts[0] === "stories" && parts[1]) return `/stories/${parts[1]}${parts[2] === "comments" ? "#comments" : ""}`;
  if (parts[0] === "library" && parts[1]) return `/resources/${parts[1]}`;
  if (parts[0] === "resources" && parts[1]) return `/resources?view=tips#${parts[1]}`;
  if (parts[0] === "encouragement" && parts[1]) return `/encouragement#note-${parts[1]}`;
  if (parts[0] === "storyCollections" && parts[1]) return `/collections/${parts[1]}`;
  if (parts[0] === "initiatives" && parts[1]) return `/awareness/${parts[1]}`;
  return null;
}

function describeTarget(path: string): string {
  const parts = path.split("/");
  if (parts[0] === "stories") return parts[2] === "comments" ? "Comment" : "Story";
  if (parts[0] === "resources") return "Community tip";
  if (parts[0] === "library") return "Library entry";
  if (parts[0] === "encouragement") return "Encouragement note";
  if (parts[0] === "resourceSuggestions") return "Resource suggestion";
  if (parts[0] === "storyCollections") return "Story collection";
  if (parts[0] === "initiatives") return "Awareness listing";
  return parts[0] || "Item";
}

/** The append-only record of moderation decisions, newest first. */
export default function ModerationLogView() {
  const fid = useId();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [count, setCount] = useState(PAGE);
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDocsOnline(query(collection(db, "moderationLog"), orderBy("at", "desc"), limit(count)));
      setEntries(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            action: x.action,
            targetPath: x.targetPath,
            reason: x.reason ?? null,
            adminUid: x.adminUid,
            atMs: x.at?.toMillis?.() ?? null,
          };
        })
      );
      setError(false);
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [count]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const me = auth.currentUser?.uid;
  const shown = entries.filter((e) => !action || e.action === action);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <div>
          <label htmlFor={`${fid}-1`} className="flex items-center gap-2 text-sm font-medium text-gray-700">
          Action
          </label>
          <select id={`${fid}-1`} value={action} onChange={(e) => setAction(e.target.value)} className="block mt-1 p-2 border border-gray-200 rounded-xl text-sm bg-white">
            <option value="">All actions</option>
            {Object.entries(ACTION_LABEL).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <p role="alert" className="p-4 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">
          The log couldn&apos;t be loaded.{" "}
          <button onClick={load} className="underline font-semibold">
            Try again
          </button>
        </p>
      ) : loading && entries.length === 0 ? (
        <p className="py-16 text-center text-gray-600">Loading the log…</p>
      ) : shown.length === 0 ? (
        <p className="py-16 text-center text-gray-600">No entries{action ? " for this action" : ""} yet.</p>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-gray-600 border-b border-gray-100">
              <tr>
                <th scope="col" className="p-3">When</th>
                <th scope="col" className="p-3">Action</th>
                <th scope="col" className="p-3">Item</th>
                <th scope="col" className="p-3">Note</th>
                <th scope="col" className="p-3">By</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => {
                const href = linkFor(e.targetPath);
                return (
                  <tr key={e.id} className="border-b border-gray-50 align-top">
                    <td className="p-3 whitespace-nowrap text-gray-700">{e.atMs ? new Date(e.atMs).toLocaleString() : "—"}</td>
                    <td className="p-3 font-semibold text-gray-900">{ACTION_LABEL[e.action] ?? e.action}</td>
                    <td className="p-3 text-gray-700">
                      {describeTarget(e.targetPath)}{" "}
                      {href ? (
                        <Link href={href} target="_blank" className="text-accent underline break-all">
                          {e.targetPath.split("/").slice(1).join("/")}
                        </Link>
                      ) : (
                        <span className="break-all">{e.targetPath.split("/").slice(1).join("/")}</span>
                      )}
                    </td>
                    <td className="p-3 text-gray-700 max-w-xs">{e.reason ?? ""}</td>
                    <td className="p-3 text-gray-700 whitespace-nowrap">{e.adminUid === me ? "You" : `Admin ${e.adminUid?.slice(0, 6)}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {entries.length === count && (
        <div className="text-center">
          <button onClick={() => setCount(count + PAGE)} disabled={loading} className="px-5 py-2.5 rounded-xl bg-gray-100 text-gray-800 text-sm font-bold disabled:opacity-60">
            {loading ? "Loading…" : "Load older entries"}
          </button>
        </div>
      )}
    </div>
  );
}
