"use client";

import { useId, useState } from "react";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { getDocOnline } from "@/lib/firestore-read";
import { auth, db } from "@/lib/firebase";

type Kind = "stories" | "resources";

const FIELDS: Record<Kind, { key: string; label: string; max: number; multiline?: boolean; optional?: boolean }[]> = {
  stories: [
    { key: "title", label: "Title", max: 200 },
    { key: "summary", label: "Short description", max: 300, optional: true },
    { key: "story", label: "Story", max: 50000, multiline: true },
    { key: "authorName", label: "Display name", max: 80 },
  ],
  resources: [
    { key: "title", label: "Title", max: 200 },
    { key: "content", label: "Details", max: 10000, multiline: true },
    { key: "authorName", label: "Display name", max: 80 },
  ],
};

const inputClass = "mt-1 w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none";

/**
 * Lets an admin correct a submission's text, typically to remove a full name or
 * other personal detail before approving it. Every edit is logged.
 */
export default function ContentEditor({ kind, id, onSaved }: { kind: Kind; id: string; onSaved: (fields: Record<string, string | null>) => void }) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "saving" | "saved" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const start = async () => {
    setState("loading");
    setMessage(null);
    try {
      const snap = await getDocOnline(doc(db, kind, id));
      const d = snap.data() ?? {};
      setValues(Object.fromEntries(FIELDS[kind].map((f) => [f.key, (d[f.key] as string | null) ?? ""])));
      setOpen(true);
      setState("idle");
    } catch (e) {
      console.error(e);
      setState("error");
      setMessage("The text couldn't be loaded.");
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = FIELDS[kind].find((f) => !f.optional && !values[f.key]?.trim());
    if (missing) {
      setMessage(`${missing.label} can't be empty.`);
      return;
    }
    setState("saving");
    setMessage(null);
    try {
      const fields: Record<string, string | null> = {};
      FIELDS[kind].forEach((f) => (fields[f.key] = values[f.key].trim() || (f.optional ? null : "")));
      if (kind === "stories") {
        const story = fields.story ?? "";
        fields.snippet = story.length > 150 ? story.substring(0, 150) + "..." : story;
      }
      const ref = doc(db, kind, id);
      const batch = writeBatch(db);
      batch.update(ref, { ...fields, editedAt: serverTimestamp(), editedBy: auth.currentUser?.uid });
      batch.set(doc(collection(db, "moderationLog")), {
        action: "edit",
        targetPath: ref.path,
        reason: note.trim() || null,
        adminUid: auth.currentUser?.uid,
        at: serverTimestamp(),
      });
      await batch.commit();
      onSaved(fields);
      setOpen(false);
      setNote("");
      setState("saved");
    } catch (err) {
      console.error(err);
      setState("error");
      setMessage("Changes couldn't be saved. Please try again.");
    }
  };

  if (!open) {
    return (
      <div className="flex items-center gap-3">
        <button onClick={start} disabled={state === "loading"} className="px-4 py-2 rounded-xl bg-gray-100 text-gray-800 text-xs font-bold disabled:opacity-60">
          {state === "loading" ? "Loading…" : "Edit text"}
        </button>
        <span aria-live="polite" className="text-xs text-gray-600">
          {state === "saved" ? "Changes saved and logged." : message}
        </span>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="p-5 rounded-xl border border-gray-200 bg-gray-50 space-y-3">
      <p className="text-sm text-gray-700">
        Use this to fix obvious typos or remove personal details (full names, schools, hospitals, contact details). Keep the
        contributor&apos;s words otherwise. Edits are logged.
      </p>
      {FIELDS[kind].map((f) => (
        <div key={f.key}>
          <label htmlFor={`${uid}-${f.key}`} className="block text-xs font-semibold text-gray-700">
            {f.label}
            {f.optional && <span className="font-normal"> (optional)</span>}
          </label>
          {f.multiline ? (
            <textarea id={`${uid}-${f.key}`} className={`${inputClass} h-56`} maxLength={f.max} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          ) : (
            <input id={`${uid}-${f.key}`} className={inputClass} maxLength={f.max} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          )}
        </div>
      ))}
      <div>
        <label htmlFor={`${uid}-note`} className="block text-xs font-semibold text-gray-700">
          What did you change? <span className="font-normal">(optional, kept in the log)</span>
        </label>
        <input id={`${uid}-note`} className={inputClass} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div aria-live="assertive">{message && <p className="text-xs text-red-700">{message}</p>}</div>
      <div className="flex gap-2">
        <button type="submit" disabled={state === "saving"} className="px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold disabled:opacity-60">
          {state === "saving" ? "Saving…" : "Save changes"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 text-xs font-bold">
          Cancel
        </button>
      </div>
    </form>
  );
}
