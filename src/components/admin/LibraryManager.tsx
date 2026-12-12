"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { collection, deleteField, doc, serverTimestamp, writeBatch, type DocumentReference } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { syncOwnerStatus } from "@/lib/submissions";
import {
  DATE_PATTERN,
  LIBRARY_AUDIENCES,
  LIBRARY_CATEGORIES,
  LIBRARY_NATURES,
  LIBRARY_TYPES,
  categoryLabel,
  fetchAllLibrary,
  fetchSuggestions,
  formatDay,
  hostOf,
  isHttpsUrl,
  natureOf,
  type LibraryAudienceId,
  type LibraryItem,
  type ResourceSuggestion,
} from "@/lib/library";

const inputClass =
  "w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-secondary/20 focus:border-secondary outline-none";

type Draft = {
  title: string;
  description: string;
  category: string;
  audiences: LibraryAudienceId[];
  type: string;
  nature: string;
  source: string;
  url: string;
  publishedOn: string;
  lastReviewedOn: string;
};

const EMPTY_DRAFT: Draft = {
  title: "",
  description: "",
  category: "",
  audiences: [],
  type: "",
  nature: "",
  source: "",
  url: "",
  publishedOn: "",
  lastReviewedOn: "",
};

type Editing = { mode: "new"; fromSuggestion?: ResourceSuggestion } | { mode: "edit"; item: LibraryItem } | null;

type LogAction = "approve" | "reject" | "archive" | "feature" | "unfeature";

/** Adds an append-only moderation log entry to a batch. */
function logTo(batch: ReturnType<typeof writeBatch>, action: LogAction, target: DocumentReference, reason: string | null = null) {
  batch.set(doc(collection(db, "moderationLog")), {
    action,
    targetPath: target.path,
    reason,
    adminUid: auth.currentUser?.uid,
    at: serverTimestamp(),
  });
}

function validate(d: Draft): string | null {
  if (!d.title.trim()) return "Add a title.";
  if (!d.description.trim()) return "Add a short description.";
  if (!d.category) return "Choose a category.";
  if (d.audiences.length === 0) return "Choose at least one audience.";
  if (!d.type) return "Choose a resource type.";
  if (!d.nature) return "Choose what kind of information this is.";
  if (!d.source.trim()) return "Name the source or organisation. Every library entry needs one.";
  if (!isHttpsUrl(d.url.trim())) return "Enter a full link that starts with https://";
  if (d.publishedOn && !DATE_PATTERN.test(d.publishedOn)) return "The publication date isn't valid.";
  if (d.lastReviewedOn && !DATE_PATTERN.test(d.lastReviewedOn)) return "The review date isn't valid.";
  if (d.nature === "clinical" && !d.lastReviewedOn)
    return "Professional medical guidance needs the date you last checked it was accurate.";
  return null;
}

export default function LibraryManager({ onChanged }: { onChanged?: () => void } = {}) {
  const fid = useId();
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [suggestions, setSuggestions] = useState<ResourceSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [showArchived, setShowArchived] = useState(false);
  const [showReviewedSuggestions, setShowReviewedSuggestions] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [lib, sug] = await Promise.all([fetchAllLibrary(), fetchSuggestions()]);
      setItems(lib);
      setSuggestions(sug);
    } catch (e) {
      console.error(e);
      setError("The library couldn't be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const run = async (action: () => Promise<void>, failure: string, success?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      await load();
      onChanged?.();
      if (success) setNotice(success);
    } catch (e) {
      console.error(e);
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  const startNew = (fromSuggestion?: ResourceSuggestion) => {
    setEditing({ mode: "new", fromSuggestion });
    setDraft(
      fromSuggestion
        ? {
            ...EMPTY_DRAFT,
            title: fromSuggestion.title,
            source: fromSuggestion.source ?? "",
            url: fromSuggestion.url && isHttpsUrl(fromSuggestion.url) ? fromSuggestion.url : "",
            category: fromSuggestion.category ?? "",
          }
        : EMPTY_DRAFT
    );
    setError(null);
    setNotice(null);
    requestAnimationFrame(() => document.getElementById("library-editor")?.scrollIntoView({ block: "start" }));
  };

  const startEdit = (item: LibraryItem) => {
    setEditing({ mode: "edit", item });
    setDraft({
      title: item.title,
      description: item.description,
      category: item.category,
      audiences: item.audiences,
      type: item.type,
      nature: item.nature,
      source: item.source,
      url: item.url,
      publishedOn: item.publishedOn ?? "",
      lastReviewedOn: item.lastReviewedOn ?? "",
    });
    setError(null);
    setNotice(null);
    requestAnimationFrame(() => document.getElementById("library-editor")?.scrollIntoView({ block: "start" }));
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const problem = validate(draft);
    if (problem) {
      setError(problem);
      return;
    }
    const fields = {
      title: draft.title.trim(),
      description: draft.description.trim(),
      category: draft.category,
      audiences: draft.audiences,
      type: draft.type,
      nature: draft.nature,
      source: draft.source.trim(),
      url: draft.url.trim(),
      publishedOn: draft.publishedOn || null,
      lastReviewedOn: draft.lastReviewedOn || null,
      updatedAt: serverTimestamp(),
    };
    run(
      async () => {
        const batch = writeBatch(db);
        if (editing.mode === "edit") {
          batch.update(doc(db, "library", editing.item.id), fields);
        } else {
          const ref = doc(collection(db, "library"));
          batch.set(ref, { ...fields, featured: false, status: "published", createdAt: serverTimestamp() });
          if (editing.fromSuggestion) {
            const sRef = doc(db, "resourceSuggestions", editing.fromSuggestion.id);
            batch.update(sRef, { status: "accepted", reviewedAt: serverTimestamp(), reviewedBy: auth.currentUser?.uid });
            await syncOwnerStatus(batch, sRef, "accepted");
            logTo(batch, "approve", sRef, `Added to library as ${ref.id}`);
          }
        }
        await batch.commit();
        setEditing(null);
        setDraft(EMPTY_DRAFT);
      },
      "The entry couldn't be saved. Please check the fields and try again.",
      editing.mode === "edit" ? "Changes saved." : "Added to the library."
    );
  };

  const setStatus = (item: LibraryItem, status: "published" | "archived") =>
    run(async () => {
      const ref = doc(db, "library", item.id);
      const batch = writeBatch(db);
      batch.update(ref, {
        status,
        updatedAt: serverTimestamp(),
        // An archived entry shouldn't stay featured.
        ...(status === "archived" ? { featured: false, featuredAt: deleteField() } : {}),
      });
      logTo(batch, status === "archived" ? "archive" : "approve", ref);
      await batch.commit();
    }, "The entry couldn't be updated.");

  const toggleFeatured = (item: LibraryItem) =>
    run(async () => {
      const ref = doc(db, "library", item.id);
      const batch = writeBatch(db);
      batch.update(
        ref,
        item.featured
          ? { featured: false, featuredAt: deleteField(), updatedAt: serverTimestamp() }
          : { featured: true, featuredAt: serverTimestamp(), updatedAt: serverTimestamp() }
      );
      logTo(batch, item.featured ? "unfeature" : "feature", ref);
      await batch.commit();
    }, "The featured setting couldn't be changed.");

  const decline = (s: ResourceSuggestion) =>
    run(async () => {
      const ref = doc(db, "resourceSuggestions", s.id);
      const batch = writeBatch(db);
      batch.update(ref, { status: "declined", reviewedAt: serverTimestamp(), reviewedBy: auth.currentUser?.uid });
      await syncOwnerStatus(batch, ref, "declined");
      logTo(batch, "reject", ref);
      await batch.commit();
    }, "The suggestion couldn't be updated.");

  if (loading) {
    return <p className="py-16 text-center text-gray-600">Loading the library…</p>;
  }

  const pending = suggestions.filter((s) => s.status === "pending");
  const shownSuggestions = showReviewedSuggestions ? suggestions : pending;
  const shownItems = items.filter((i) => (showArchived ? i.status === "archived" : i.status === "published"));

  return (
    <div className="space-y-6">
      <div>
        <button
          onClick={() => startNew()}
          className="px-5 py-2.5 rounded-xl bg-secondary text-white text-sm font-bold hover:opacity-90 disabled:opacity-60"
          disabled={busy}
        >
          Add a resource
        </button>
      </div>

      <div aria-live="polite">
        {error && <p className="p-4 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">{error}</p>}
        {notice && <p className="p-4 rounded-xl bg-green-50 border border-green-100 text-sm text-green-800">{notice}</p>}
      </div>

      {editing && (
        <form id="library-editor" onSubmit={save} noValidate className="bg-white rounded-xl border border-secondary/40 p-6 space-y-4 scroll-mt-28">
          <h3 className="font-bold text-gray-900">{editing.mode === "edit" ? `Edit “${editing.item.title}”` : "New library entry"}</h3>
          {editing.mode === "new" && editing.fromSuggestion && (
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-700">
              <p className="font-semibold text-gray-900">From a community suggestion</p>
              <p>&ldquo;{editing.fromSuggestion.note}&rdquo;</p>
              {editing.fromSuggestion.url && <p className="break-all">Suggested link: {editing.fromSuggestion.url}</p>}
              <p className="mt-1">Check the source yourself and write the description in your own words.</p>
            </div>
          )}
          <div>
            <label htmlFor={`${fid}-1`} className="block text-xs font-semibold text-gray-700">
            Title
            </label>
            <input id={`${fid}-1`} className={`${inputClass} mt-1`} maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </div>
          <div>
            <label htmlFor={`${fid}-2`} className="block text-xs font-semibold text-gray-700">
            Description
            </label>
            <textarea id={`${fid}-2`}
              className={`${inputClass} mt-1 h-28`}
              maxLength={2000}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${fid}-3`} className="block text-xs font-semibold text-gray-700">
              Source or organisation
              </label>
              <input id={`${fid}-3`} className={`${inputClass} mt-1`} maxLength={150} value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`${fid}-4`} className="block text-xs font-semibold text-gray-700">
              Link (https://…)
              </label>
              <input id={`${fid}-4`}
                className={`${inputClass} mt-1`}
                type="url"
                maxLength={2000}
                value={draft.url}
                onChange={(e) => setDraft({ ...draft, url: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={`${fid}-5`} className="block text-xs font-semibold text-gray-700">
              Category
              </label>
              <select id={`${fid}-5`} className={`${inputClass} mt-1`} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                <option value="">Choose…</option>
                {LIBRARY_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${fid}-6`} className="block text-xs font-semibold text-gray-700">
              Type
              </label>
              <select id={`${fid}-6`} className={`${inputClass} mt-1`} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })}>
                <option value="">Choose…</option>
                {LIBRARY_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${fid}-7`} className="block text-xs font-semibold text-gray-700">
              Published <span className="font-normal">(optional)</span>
              </label>
              <input id={`${fid}-7`} className={`${inputClass} mt-1`} type="date" value={draft.publishedOn} onChange={(e) => setDraft({ ...draft, publishedOn: e.target.value })} />
            </div>
            <div>
              <label htmlFor={`${fid}-8`} className="block text-xs font-semibold text-gray-700">
              Last reviewed {draft.nature === "clinical" ? <span className="font-normal">(required)</span> : <span className="font-normal">(optional)</span>}
              </label>
              <input id={`${fid}-8`}
                className={`${inputClass} mt-1`}
                type="date"
                value={draft.lastReviewedOn}
                onChange={(e) => setDraft({ ...draft, lastReviewedOn: e.target.value })}
              />
            </div>
          </div>

          <fieldset>
            <legend className="text-xs font-semibold text-gray-700 mb-2">Who it&apos;s for</legend>
            <div className="flex flex-wrap gap-2">
              {LIBRARY_AUDIENCES.map((a) => {
                const checked = draft.audiences.includes(a.id);
                return (
                  <label key={a.id} className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-sm cursor-pointer ${checked ? "border-secondary bg-secondary/5" : "border-gray-200"}`}>
                    <input
                      type="checkbox"
                      className="accent-secondary"
                      checked={checked}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          audiences: e.target.checked ? [...draft.audiences, a.id] : draft.audiences.filter((x) => x !== a.id),
                        })
                      }
                    />
                    {a.label}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xs font-semibold text-gray-700 mb-2">What kind of information is this?</legend>
            <div className="space-y-2">
              {LIBRARY_NATURES.map((n) => (
                <label key={n.id} className={`flex items-start gap-3 p-3 rounded-xl border text-sm cursor-pointer ${draft.nature === n.id ? "border-secondary bg-secondary/5" : "border-gray-200"}`}>
                  <input type="radio" name="nature" className="mt-1 accent-secondary" checked={draft.nature === n.id} onChange={() => setDraft({ ...draft, nature: n.id })} />
                  <span>
                    <span className="font-semibold text-gray-900">{n.label}</span>
                    <span className="block text-gray-600">{n.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-60">
              {busy ? "Saving…" : editing.mode === "edit" ? "Save changes" : "Add to library"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setError(null);
              }}
              className="px-5 py-2.5 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <section aria-labelledby="suggestions-heading" className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 id="suggestions-heading" className="font-bold text-gray-900">
            Community suggestions <span className="text-gray-600 font-normal">({pending.length} waiting)</span>
          </h3>
          <label className="inline-flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={showReviewedSuggestions} onChange={(e) => setShowReviewedSuggestions(e.target.checked)} />
            Show reviewed
          </label>
        </div>
        {shownSuggestions.length === 0 ? (
          <p className="text-sm text-gray-600">No suggestions waiting.</p>
        ) : (
          <ul className="space-y-3">
            {shownSuggestions.map((s) => (
              <li key={s.id} className="p-4 rounded-2xl border border-gray-100 bg-gray-50">
                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                  <div className="flex-1 min-w-0 text-sm">
                    <p className="font-bold text-gray-900">
                      {s.title}
                      {s.status !== "pending" && <span className="ml-2 text-xs font-semibold text-gray-600">({s.status})</span>}
                    </p>
                    {s.url && (
                      <p className="text-gray-700 break-all">
                        {/* Shown as text, not a link: it's unreviewed public input. */}
                        Link: {s.url}
                      </p>
                    )}
                    {(s.source || s.category) && (
                      <p className="text-gray-700">
                        {s.source ?? "Unknown source"}
                        {s.category ? ` · ${categoryLabel(s.category)}` : ""}
                      </p>
                    )}
                    <p className="text-gray-800 mt-1">&ldquo;{s.note}&rdquo;</p>
                    <p className="text-xs text-gray-600 mt-1">
                      {s.authorName ? `From ${s.authorName}` : "Anonymous"}
                      {s.createdAtMs ? ` · ${new Date(s.createdAtMs).toLocaleDateString()}` : ""}
                    </p>
                  </div>
                  {s.status === "pending" && (
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => startNew(s)} disabled={busy} className="px-3 py-2 rounded-xl bg-secondary text-white text-xs font-bold disabled:opacity-60">
                        Use this suggestion
                      </button>
                      <button onClick={() => decline(s)} disabled={busy} className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 text-xs font-bold disabled:opacity-60">
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="entries-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="entries-heading" className="font-bold text-gray-900">
            {showArchived ? "Archived entries" : "Published entries"} <span className="text-gray-600 font-normal">({shownItems.length})</span>
          </h3>
          <button onClick={() => setShowArchived(!showArchived)} className="text-sm font-semibold text-secondary hover:underline">
            {showArchived ? "Show published" : "Show archived"}
          </button>
        </div>
        {shownItems.length === 0 ? (
          <p className="text-sm text-gray-600 py-6 text-center">
            {showArchived ? "Nothing archived." : "No entries yet. Use “Add a resource” to start the library."}
          </p>
        ) : (
          <ol className="space-y-3">
            {shownItems.map((i) => (
              <li key={i.id} className="bg-white rounded-2xl border border-gray-100 p-4">
                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-900">
                      {i.title}
                      {i.featured && <span className="ml-2 text-xs font-semibold text-amber-800">(featured)</span>}
                    </p>
                    <p className="text-sm text-gray-600">
                      {categoryLabel(i.category)} · {natureOf(i.nature).label} · {i.source} · {hostOf(i.url)}
                    </p>
                    <p className="text-xs text-gray-600">
                      {i.lastReviewedOn ? `Last reviewed ${formatDay(i.lastReviewedOn)}` : "No review date"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button onClick={() => startEdit(i)} disabled={busy} className="px-3 py-2 rounded-xl bg-gray-50 text-gray-700 text-xs font-bold disabled:opacity-60">
                      Edit
                    </button>
                    {i.status === "published" && (
                      <button
                        onClick={() => toggleFeatured(i)}
                        disabled={busy}
                        aria-pressed={i.featured}
                        className="px-3 py-2 rounded-xl border border-amber-200 text-amber-800 text-xs font-bold disabled:opacity-60"
                      >
                        {i.featured ? "Unfeature" : "Feature"}
                      </button>
                    )}
                    <button
                      onClick={() => setStatus(i, i.status === "published" ? "archived" : "published")}
                      disabled={busy}
                      className="px-3 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold disabled:opacity-60"
                    >
                      {i.status === "published" ? "Archive" : "Restore"}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
