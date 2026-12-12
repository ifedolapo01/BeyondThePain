"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";

import {
  INITIATIVE_KINDS,
  LIMITS,
  formatDateRange,
  groupByTiming,
  isHttpsLink,
  isIsoDate,
  kindLabel,
  timingOf,
  todayIso,
  type Initiative,
} from "@/lib/initiatives";
import {
  createInitiative,
  deleteInitiative,
  fetchAllInitiatives,
  setInitiativeFlags,
  updateInitiative,
  type InitiativeInput,
} from "@/lib/initiatives-client";

const inputClass =
  "w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none";
const smallButton = "px-3 py-2 rounded-xl bg-gray-50 text-gray-700 text-xs font-bold hover:bg-gray-100 disabled:opacity-40";

type View = "current" | "past" | "drafts";
type Editing = { mode: "new" } | { mode: "edit"; initiative: Initiative } | null;

/**
 * Awareness campaigns, events, awareness days, educational initiatives and
 * partnerships. Admins add real listings only; nothing is pre-filled.
 */
export default function InitiativesManager() {
  const [items, setItems] = useState<Initiative[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>("current");
  const [editing, setEditing] = useState<Editing>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchAllInitiatives());
      setLoadError(false);
    } catch (e) {
      console.error(e);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const today = todayIso();
  const lists = useMemo(() => {
    const published = groupByTiming(items.filter((i) => i.status === "published"), today);
    const drafts = groupByTiming(items.filter((i) => i.status === "draft"), today);
    return {
      current: [...published.now, ...published.upcoming, ...published.ongoing],
      past: published.past,
      drafts: [...drafts.now, ...drafts.upcoming, ...drafts.ongoing, ...drafts.past],
    } satisfies Record<View, Initiative[]>;
  }, [items, today]);

  const run = async (action: () => Promise<string>, failure: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setNotice(await action());
      await load();
    } catch (e) {
      console.error(e);
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <p className="py-16 text-center text-gray-600">Loading awareness listings…</p>;
  if (loadError) {
    return (
      <div className="py-16 text-center">
        <p className="text-gray-700">Awareness listings couldn&apos;t be loaded.</p>
        <button onClick={() => { setLoading(true); load(); }} className="mt-4 px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold">
          Try again
        </button>
      </div>
    );
  }

  if (editing) {
    return (
      <InitiativeEditor
        key={editing.mode === "edit" ? editing.initiative.id : "new"}
        initial={editing.mode === "edit" ? editing.initiative : null}
        onCancel={() => setEditing(null)}
        onSaved={async (message, status) => {
          setEditing(null);
          setNotice(message);
          setView(status === "draft" ? "drafts" : "current");
          await load();
        }}
      />
    );
  }

  const VIEWS: { id: View; label: string }[] = [
    { id: "current", label: `Current and upcoming (${lists.current.length})` },
    { id: "past", label: `Past (${lists.past.length})` },
    { id: "drafts", label: `Drafts (${lists.drafts.length})` },
  ];
  const shown = lists[view];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div role="group" aria-label="Which listings to show" className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-gray-100">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={view === v.id}
              onClick={() => setView(v.id)}
              className={`px-3 py-2 rounded-lg text-sm font-semibold ${view === v.id ? "bg-white text-gray-900 shadow-sm" : "text-gray-700 hover:text-gray-900"}`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <button onClick={() => setEditing({ mode: "new" })} className="px-5 py-2.5 rounded-xl bg-accent text-white text-sm font-bold hover:bg-accent-hover">
          New listing
        </button>
      </div>

      <p className="text-sm text-gray-600">
        List real campaigns, events and partnerships only, ideally with a link to the organiser. Highlighted listings
        appear on the homepage while they&apos;re current or coming up. Changes can take about a minute to show on the
        public list.
      </p>

      <div aria-live="polite">
        {error && <p className="p-4 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">{error}</p>}
        {notice && <p className="p-4 rounded-xl bg-green-50 border border-green-100 text-sm text-green-800">{notice}</p>}
      </div>

      {shown.length === 0 ? (
        <div className="text-center py-14 px-6 rounded-2xl border border-dashed border-gray-300 bg-white">
          <p className="text-lg font-semibold text-gray-900">
            {view === "current" ? "Nothing current or coming up" : view === "past" ? "No past listings" : "No drafts"}
          </p>
          {view === "current" && <p className="text-gray-700 mt-2">Add a campaign, event, awareness day, educational initiative or partnership.</p>}
        </div>
      ) : (
        <ul className="space-y-3">
          {shown.map((i) => {
            const timing = timingOf(i, today);
            const isPublished = i.status === "published";
            const dates = formatDateRange(i.startDate, i.endDate);
            return (
              <li key={i.id} className={`bg-white rounded-xl border p-4 ${isPublished ? "border-gray-100" : "border-dashed border-gray-300 bg-gray-50"}`}>
                <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-900">
                      {i.title}
                      {!isPublished && <span className="ml-2 align-middle text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-200">Draft</span>}
                      {isPublished && i.featured && timing !== "past" && (
                        <span className="ml-2 align-middle text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">On the homepage</span>
                      )}
                    </p>
                    <p className="text-sm text-gray-600">
                      {kindLabel(i.kind)} · {dates ?? "No dates"}
                      {i.location && ` · ${i.location}`}
                    </p>
                  </div>
                  {confirmDelete === i.id ? (
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Confirm deleting ${i.title}`}>
                      <span className="text-sm text-gray-800">Delete this listing permanently?</span>
                      <button
                        onClick={() => {
                          setConfirmDelete(null);
                          run(async () => {
                            await deleteInitiative(i);
                            return `“${i.title}” was deleted.`;
                          }, `“${i.title}” couldn't be deleted.`);
                        }}
                        disabled={busy}
                        className="px-3 py-2 rounded-xl bg-red-700 text-white text-xs font-bold disabled:opacity-60"
                      >
                        Delete
                      </button>
                      <button onClick={() => setConfirmDelete(null)} className={smallButton}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => setEditing({ mode: "edit", initiative: i })} disabled={busy} className={smallButton} aria-label={`Edit ${i.title}`}>
                        Edit
                      </button>
                      <button
                        onClick={() =>
                          run(async () => {
                            await setInitiativeFlags(i, { status: isPublished ? "draft" : "published" });
                            return isPublished ? `“${i.title}” moved to drafts.` : `“${i.title}” is published.`;
                          }, `“${i.title}” couldn't be updated.`)
                        }
                        disabled={busy}
                        className={smallButton}
                        aria-label={`${isPublished ? "Unpublish" : "Publish"} ${i.title}`}
                      >
                        {isPublished ? "Unpublish" : "Publish"}
                      </button>
                      {isPublished && timing !== "past" && (
                        <button
                          onClick={() =>
                            run(async () => {
                              await setInitiativeFlags(i, { featured: !i.featured });
                              return i.featured ? `“${i.title}” is no longer on the homepage.` : `“${i.title}” is highlighted on the homepage.`;
                            }, `“${i.title}” couldn't be updated.`)
                          }
                          disabled={busy}
                          className={smallButton}
                          aria-label={`${i.featured ? "Remove from homepage" : "Highlight on homepage"}: ${i.title}`}
                        >
                          {i.featured ? "Remove from homepage" : "Highlight on homepage"}
                        </button>
                      )}
                      {isPublished && (
                        <Link href={`/awareness/${i.id}`} className={smallButton} aria-label={`View ${i.title}`}>
                          View
                        </Link>
                      )}
                      <button onClick={() => setConfirmDelete(i.id)} disabled={busy} className={`${smallButton} text-red-700`} aria-label={`Delete ${i.title}`}>
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const EMPTY: InitiativeInput = {
  kind: "event",
  title: "",
  summary: "",
  details: "",
  startDate: null,
  endDate: null,
  timeNote: "",
  location: "",
  organiser: "",
  link: "",
  status: "draft",
  featured: false,
};

function validate(d: InitiativeInput): string | null {
  if (!d.title.trim()) return "Add a title.";
  if (!d.summary.trim()) return "Add a short summary.";
  if (d.startDate && !isIsoDate(d.startDate)) return "The start date isn't valid.";
  if (d.endDate && !d.startDate) return "Add a start date, or clear the end date.";
  if (d.endDate && !isIsoDate(d.endDate)) return "The end date isn't valid.";
  if (d.startDate && d.endDate && d.endDate < d.startDate) return "The end date can't be before the start date.";
  if (d.link.trim() && !isHttpsLink(d.link.trim())) return "Enter a full link that starts with https://";
  return null;
}

function InitiativeEditor({
  initial,
  onCancel,
  onSaved,
}: {
  initial: Initiative | null;
  onCancel: () => void;
  onSaved: (message: string, status: Initiative["status"]) => void;
}) {
  const fid = useId();
  const id = (k: string) => `${fid}-${k}`;
  const [d, setD] = useState<InitiativeInput>(() => {
    if (!initial) return EMPTY;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id: _id, ...rest } = initial;
    return rest;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof InitiativeInput>(k: K, v: InitiativeInput[K]) => setD((prev) => ({ ...prev, [k]: v }));
  const isPast = d.startDate ? timingOf(d, todayIso()) === "past" : false;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validate(d);
    if (problem) return setError(problem);
    setError(null);
    setSaving(true);
    const value = { ...d, featured: d.status === "published" && d.featured };
    try {
      if (initial) await updateInitiative(initial.id, value);
      else await createInitiative(value);
      const what = `“${d.title.trim()}”`;
      onSaved(initial ? `${what} was saved.` : `${what} was created${value.status === "published" ? " and published" : " as a draft"}.`, value.status);
    } catch (err) {
      console.error(err);
      setError("The listing couldn't be saved. Please try again.");
      setSaving(false);
    }
  };

  const text = (key: "title" | "timeNote" | "location" | "organiser" | "link", label: string, hint?: string, optional = true) => (
    <div>
      <label htmlFor={id(key)} className="block text-sm font-semibold text-gray-800">
        {label} {optional && <span className="font-normal text-gray-600">(optional)</span>}
      </label>
      <input
        id={id(key)}
        type={key === "link" ? "url" : "text"}
        inputMode={key === "link" ? "url" : undefined}
        className={`${inputClass} mt-1`}
        maxLength={LIMITS[key]}
        value={d[key]}
        onChange={(e) => set(key, e.target.value)}
        required={!optional}
        aria-describedby={hint ? id(`${key}-hint`) : undefined}
      />
      {hint && (
        <p id={id(`${key}-hint`)} className="mt-1 text-xs text-gray-600">
          {hint}
        </p>
      )}
    </div>
  );

  return (
    <form onSubmit={save} noValidate className="space-y-6 bg-white rounded-2xl border border-gray-100 p-5 sm:p-6" aria-labelledby={id("heading")}>
      <h3 id={id("heading")} className="text-lg font-bold text-gray-900">
        {initial ? `Edit “${initial.title}”` : "New listing"}
      </h3>

      <div>
        <label htmlFor={id("kind")} className="block text-sm font-semibold text-gray-800">
          Type
        </label>
        <select id={id("kind")} className={`${inputClass} mt-1`} value={d.kind} onChange={(e) => set("kind", e.target.value as InitiativeInput["kind"])}>
          {INITIATIVE_KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
      </div>

      {text("title", "Title", undefined, false)}

      <div>
        <label htmlFor={id("summary")} className="block text-sm font-semibold text-gray-800">
          Summary
        </label>
        <textarea
          id={id("summary")}
          className={`${inputClass} mt-1`}
          rows={2}
          maxLength={LIMITS.summary}
          value={d.summary}
          onChange={(e) => set("summary", e.target.value)}
          required
          aria-describedby={id("summary-hint")}
        />
        <p id={id("summary-hint")} className="mt-1 text-xs text-gray-600">
          One or two sentences, shown on the list. {d.summary.length}/{LIMITS.summary}
        </p>
      </div>

      <div>
        <label htmlFor={id("details")} className="block text-sm font-semibold text-gray-800">
          Details <span className="font-normal text-gray-600">(optional)</span>
        </label>
        <textarea
          id={id("details")}
          className={`${inputClass} mt-1`}
          rows={6}
          maxLength={LIMITS.details}
          value={d.details}
          onChange={(e) => set("details", e.target.value)}
          aria-describedby={id("details-hint")}
        />
        <p id={id("details-hint")} className="mt-1 text-xs text-gray-600">
          Shown on the listing&apos;s own page. Leave a blank line between paragraphs. {d.details.length}/{LIMITS.details}
        </p>
      </div>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="text-sm font-semibold text-gray-800 mb-1">Dates</legend>
        <div>
          <label htmlFor={id("start")} className="block text-xs font-semibold text-gray-700">
            Start date <span className="font-normal text-gray-600">(optional)</span>
          </label>
          <input id={id("start")} type="date" className={`${inputClass} mt-1`} value={d.startDate ?? ""} onChange={(e) => {
              const v = e.target.value || null;
              // An end date without a start date isn't allowed; one before the start would be refused.
              setD((prev) => ({ ...prev, startDate: v, endDate: v && prev.endDate && prev.endDate >= v ? prev.endDate : null }));
            }} />
        </div>
        <div>
          <label htmlFor={id("end")} className="block text-xs font-semibold text-gray-700">
            End date <span className="font-normal text-gray-600">(optional, for more than one day)</span>
          </label>
          <input
            id={id("end")}
            type="date"
            className={`${inputClass} mt-1`}
            min={d.startDate ?? undefined}
            disabled={!d.startDate}
            value={d.endDate ?? ""}
            onChange={(e) => set("endDate", e.target.value || null)}
          />
        </div>
        <p className="sm:col-span-2 text-xs text-gray-600">
          Leave both empty for something ongoing, such as a partnership. Dated listings move to &quot;Past&quot; after their last day.
        </p>
      </fieldset>

      {text("timeNote", "Time", "For example: 6pm–8pm WAT, or All day.")}
      {text("location", "Where", "A place, or Online.")}
      {text("organiser", "Organised by", "The organisation or partner running it.")}
      {text("link", "Link for more information", "Must start with https://, ideally the organiser's own page.")}

      <div className="space-y-3">
        <label className="flex items-start gap-3 text-sm text-gray-800">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-accent"
            checked={d.status === "published"}
            onChange={(e) => set("status", e.target.checked ? "published" : "draft")}
          />
          <span>
            <span className="font-semibold">Published</span>
            <span className="block text-gray-600">Leave unticked to keep it as a draft only admins can see.</span>
          </span>
        </label>
        <label className={`flex items-start gap-3 text-sm ${d.status === "published" && !isPast ? "text-gray-800" : "text-gray-500"}`}>
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-accent"
            checked={d.featured && d.status === "published"}
            disabled={d.status !== "published" || isPast}
            onChange={(e) => set("featured", e.target.checked)}
          />
          <span>
            <span className="font-semibold">Highlight on the homepage</span>
            <span className="block">
              {isPast ? "Past listings aren't shown on the homepage." : "Up to three current or upcoming highlights show, soonest first."}
            </span>
          </span>
        </label>
      </div>

      <div aria-live="polite">{error && <p className="p-4 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">{error}</p>}</div>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-60">
          {saving ? "Saving…" : initial ? "Save changes" : "Create listing"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="px-5 py-2.5 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold">
          Cancel
        </button>
      </div>
    </form>
  );
}
