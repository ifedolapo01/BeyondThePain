"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { isBookmarked, setBookmark, type BookmarkKind } from "@/lib/engagement";
import { useVisitor, VisitorUnavailableError } from "@/lib/visitor";

type Props = {
  kind: BookmarkKind;
  targetId: string;
  title: string;
  compact?: boolean;
};

export default function BookmarkButton({ kind, targetId, title, compact = false }: Props) {
  const { uid, ready } = useVisitor();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    if (!uid) return;
    isBookmarked(uid, kind, targetId)
      .then(setSaved)
      .catch((e) => console.error("Couldn't check bookmark:", e));
  }, [uid, kind, targetId]);

  const toggle = async () => {
    const next = !saved;
    setBusy(true);
    setMessage(null);
    setSaved(next);
    try {
      await setBookmark(kind, targetId, title, next);
      setMessage({ text: next ? "Saved" : "Removed from saved" });
    } catch (e) {
      console.error("Bookmark failed:", e);
      setSaved(!next);
      setMessage({
        text: e instanceof VisitorUnavailableError ? e.message : "That didn't work. Please try again.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  };

  const label = saved ? `Saved` : compact ? "Save" : `Save for later`;

  return (
    <span className="inline-flex items-center gap-2 flex-wrap">
      <button
        type="button"
        onClick={toggle}
        disabled={!ready || busy}
        aria-pressed={saved}
        aria-label={saved ? `Remove “${title}” from saved` : `Save “${title}” for later`}
        className={`inline-flex items-center gap-1.5 rounded-full border font-medium transition-colors disabled:cursor-wait ${
          compact ? "px-3 py-1.5 text-xs min-h-9" : "px-4 py-2 text-sm min-h-11"
        } ${saved ? "bg-gray-900 text-white border-gray-900" : "bg-white text-gray-800 border-gray-200 hover:border-gray-400"}`}
      >
        <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
        </svg>
        {label}
      </button>
      <span aria-live="polite" className={`text-xs ${message?.error ? "text-red-700" : "text-gray-600"}`}>
        {message?.text}
        {message && !message.error && saved && (
          <>
            {" · "}
            <Link href="/saved" className="underline">
              View saved
            </Link>
          </>
        )}
      </span>
    </span>
  );
}
