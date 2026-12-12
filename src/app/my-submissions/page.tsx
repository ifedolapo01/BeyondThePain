"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useVisitor } from "@/lib/visitor";
import { formatDate } from "@/lib/stories";
import { SITE } from "@/lib/site";
import { KIND_LABEL, describeStatus, forgetSubmission, listMySubmissions, type MySubmission } from "@/lib/submissions";

const TONE = {
  wait: "bg-amber-50 text-amber-900 border-amber-200",
  good: "bg-green-50 text-green-900 border-green-200",
  neutral: "bg-gray-100 text-gray-800 border-gray-200",
};

export default function MySubmissionsPage() {
  const { uid, ready } = useVisitor();
  const [items, setItems] = useState<MySubmission[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!uid) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setItems([]);
      return;
    }
    listMySubmissions(uid)
      .then(setItems)
      .catch((e) => {
        console.error("Couldn't load submissions:", e);
        setError(true);
      });
  }, [uid, ready]);

  const forget = async (s: MySubmission) => {
    if (!uid) return;
    setItems((list) => list?.filter((i) => i.id !== s.id) ?? null);
    try {
      await forgetSubmission(uid, s.id);
    } catch {
      setItems((list) => (list ? [s, ...list] : list));
    }
  };

  return (
    <div className="max-w-3xl mx-auto pt-8 pb-16 px-4">
      <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-3">My submissions</h1>
      <p className="text-gray-700 mb-8 leading-relaxed">
        Stories, tips and suggestions you&apos;ve sent from this browser, and where each one is in review. Only you can see
        this list. Clearing your browser data, or using another browser, starts a new list.
      </p>

      {error ? (
        <div role="alert" className="p-6 rounded-2xl bg-white border border-gray-100 text-center">
          <p className="text-gray-900 font-semibold mb-2">We couldn&apos;t load your submissions right now.</p>
          <button onClick={() => window.location.reload()} className="text-accent font-bold hover:underline">
            Try again
          </button>
        </div>
      ) : items === null ? (
        <p role="status" className="text-gray-600">
          Loading…
        </p>
      ) : items.length === 0 ? (
        <div className="text-center py-14 px-4 bg-white rounded-2xl border border-dashed border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Nothing here yet</h2>
          <p className="text-gray-700 mb-6 max-w-md mx-auto">
            When you share a story, a tip or a resource suggestion from this browser, you can follow its progress here.
          </p>
          <Link href="/submit" className="px-6 py-3 rounded-full bg-accent text-white font-semibold hover:bg-accent-hover">
            Share with the community
          </Link>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {items.map((s) => {
              const st = describeStatus(s.kind, s.status, s.targetId);
              return (
                <li key={s.id} className="p-4 bg-white rounded-2xl border border-gray-100">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">{KIND_LABEL[s.kind]}</p>
                      <p className="font-semibold text-gray-900 break-words">{s.title}</p>
                      {s.createdAtMs && <p className="text-xs text-gray-600">Sent {formatDate(s.createdAtMs)}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${TONE[st.tone]}`}>{st.label}</span>
                      {st.href && (
                        <Link href={st.href} className="text-sm font-semibold text-accent underline">
                          View
                        </Link>
                      )}
                      <button
                        onClick={() => forget(s)}
                        className="px-3 py-2 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-100"
                        aria-label={`Remove “${s.title}” from this list`}
                      >
                        Remove from list
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-8 p-4 rounded-2xl bg-gray-50 border border-gray-200 text-sm text-gray-700 space-y-2">
            <p>
              <strong>Removing an item from this list</strong> only hides it here. It doesn&apos;t withdraw or delete your
              submission.
            </p>
            <p>
              To ask for something you shared to be taken down, or to ask why it wasn&apos;t published, email{" "}
              <a href={`mailto:${SITE.contactEmail}`} className="underline">
                {SITE.contactEmail}
              </a>{" "}
              with its title.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
