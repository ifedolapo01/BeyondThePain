"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";

import {
  COLLECTION_DESCRIPTION_MAX,
  COLLECTION_TITLE_MAX,
  MAX_COLLECTION_STORIES,
  SUGGESTED_COLLECTIONS,
  collectionSlug,
  isValidCollectionSlug,
  type StoryCollection,
} from "@/lib/collections";
import {
  CollectionExistsError,
  addSuggestedCollections,
  createCollection,
  deleteCollection,
  fetchAllCollections,
  saveCollectionOrder,
  setCollectionStatus,
  updateCollection,
} from "@/lib/collections-client";
import { fetchPublishedStories, type StorySummary } from "@/lib/stories";

const inputClass =
  "w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none";
const smallButton = "px-3 py-2 rounded-xl bg-gray-50 text-gray-700 text-xs font-bold hover:bg-gray-100 disabled:opacity-40";

const SUGGESTIONS = SUGGESTED_COLLECTIONS.map((s) => ({ ...s, slug: collectionSlug(s.title) }));

type Editing = { mode: "new" } | { mode: "edit"; collection: StoryCollection } | null;

/**
 * Create and curate story collections: choose published stories, put them in
 * order, and publish when ready. Deleting a collection never touches its stories.
 */
export default function CollectionsManager() {
  const [collections, setCollections] = useState<StoryCollection[]>([]);
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([fetchAllCollections(), fetchPublishedStories()]);
      setCollections(c);
      setStories(s);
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

  const published = useMemo(() => new Map(stories.map((s) => [s.id, s])), [stories]);
  const missingSuggestions = SUGGESTIONS.filter((s) => !collections.some((c) => c.slug === s.slug));

  const run = async (action: () => Promise<string | void>, failure: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const message = await action();
      if (message) setNotice(message);
      await load();
    } catch (e) {
      console.error(e);
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, delta: number) => {
    const next = [...collections];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    run(() => saveCollectionOrder(next), `“${item.title}” couldn't be moved.`);
  };

  if (loading) return <p className="py-16 text-center text-gray-600">Loading collections…</p>;
  if (loadError) {
    return (
      <div className="py-16 text-center">
        <p className="text-gray-700">Collections couldn&apos;t be loaded.</p>
        <button onClick={() => { setLoading(true); load(); }} className="mt-4 px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold">
          Try again
        </button>
      </div>
    );
  }

  if (editing) {
    return (
      <CollectionEditor
        key={editing.mode === "edit" ? editing.collection.slug : "new"}
        initial={editing.mode === "edit" ? editing.collection : null}
        nextOrder={collections.reduce((m, c) => Math.max(m, c.order), 0) + 1}
        stories={stories}
        published={published}
        onCancel={() => setEditing(null)}
        onSaved={async (message) => {
          setEditing(null);
          setNotice(message);
          await load();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <button
          onClick={() => setEditing({ mode: "new" })}
          className="px-5 py-2.5 rounded-xl bg-accent text-white text-sm font-bold hover:bg-accent-hover"
        >
          New collection
        </button>
        {missingSuggestions.length > 0 && (
          <button
            onClick={() =>
              run(async () => {
                const n = await addSuggestedCollections(missingSuggestions, collections);
                return `${n} suggested ${n === 1 ? "collection" : "collections"} added as drafts. Add stories, then publish.`;
              }, "The suggested collections couldn't be added.")
            }
            disabled={busy}
            className="px-5 py-2.5 rounded-xl border border-gray-300 text-gray-800 text-sm font-bold hover:border-gray-500 disabled:opacity-60"
          >
            {collections.length === 0 ? `Add the ${missingSuggestions.length} suggested collections` : "Add missing suggested collections"}
          </button>
        )}
      </div>

      <p className="text-sm text-gray-600">
        Readers only see published collections that contain at least one published story. Changes can take about a
        minute to show on the public pages.
      </p>

      <div aria-live="polite">
        {error && <p className="p-4 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">{error}</p>}
        {notice && <p className="p-4 rounded-xl bg-green-50 border border-green-100 text-sm text-green-800">{notice}</p>}
      </div>

      {collections.length === 0 ? (
        <div className="text-center py-16 px-6 rounded-2xl border border-dashed border-gray-300 bg-white">
          <p className="text-lg font-semibold text-gray-900">No collections yet</p>
          <p className="text-gray-700 mt-2">Start one from scratch, or add the suggested themes as drafts.</p>
        </div>
      ) : (
        <ol className="space-y-3">
          {collections.map((c, i) => {
            const visible = c.storyIds.filter((id) => published.has(id)).length;
            const hidden = c.storyIds.length - visible;
            const isPublished = c.status === "published";
            return (
              <li key={c.slug} className={`bg-white rounded-xl border p-4 ${isPublished ? "border-gray-100" : "border-dashed border-gray-300 bg-gray-50"}`}>
                <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-900">
                      {c.title}
                      <span
                        className={`ml-2 align-middle text-xs font-semibold px-2 py-0.5 rounded-full ${
                          isPublished ? "bg-green-50 text-green-800 border border-green-200" : "bg-gray-100 text-gray-700 border border-gray-200"
                        }`}
                      >
                        {isPublished ? "Published" : "Draft"}
                      </span>
                    </p>
                    <p className="text-sm text-gray-600">
                      {visible} published {visible === 1 ? "story" : "stories"}
                      {hidden > 0 && ` · ${hidden} no longer published (hidden from readers)`}
                      {isPublished && visible === 0 && " · not shown to readers until it has a story"}
                    </p>
                  </div>
                  {confirmDelete === c.slug ? (
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Confirm deleting ${c.title}`}>
                      <span className="text-sm text-gray-800">Delete this collection? Its stories stay published.</span>
                      <button
                        onClick={() => {
                          setConfirmDelete(null);
                          run(async () => {
                            await deleteCollection(c.slug, c.title);
                            return `“${c.title}” was deleted.`;
                          }, `“${c.title}” couldn't be deleted.`);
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
                      <button onClick={() => move(i, -1)} disabled={busy || i === 0} aria-label={`Move ${c.title} up`} className={smallButton}>
                        ↑
                      </button>
                      <button onClick={() => move(i, 1)} disabled={busy || i === collections.length - 1} aria-label={`Move ${c.title} down`} className={smallButton}>
                        ↓
                      </button>
                      <button onClick={() => setEditing({ mode: "edit", collection: c })} disabled={busy} className={smallButton} aria-label={`Edit ${c.title}`}>
                        Edit
                      </button>
                      <button
                        onClick={() =>
                          run(async () => {
                            await setCollectionStatus(c.slug, isPublished ? "draft" : "published");
                            return isPublished ? `“${c.title}” moved to drafts.` : `“${c.title}” is published.`;
                          }, `“${c.title}” couldn't be updated.`)
                        }
                        disabled={busy}
                        className={smallButton}
                        aria-label={`${isPublished ? "Unpublish" : "Publish"} ${c.title}`}
                      >
                        {isPublished ? "Unpublish" : "Publish"}
                      </button>
                      {isPublished && visible > 0 && (
                        <Link href={`/collections/${c.slug}`} className={smallButton} aria-label={`View ${c.title}`}>
                          View
                        </Link>
                      )}
                      <button onClick={() => setConfirmDelete(c.slug)} disabled={busy} className={`${smallButton} text-red-700`} aria-label={`Delete ${c.title}`}>
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function CollectionEditor({
  initial,
  nextOrder,
  stories,
  published,
  onCancel,
  onSaved,
}: {
  initial: StoryCollection | null;
  nextOrder: number;
  stories: StorySummary[];
  published: Map<string, StorySummary>;
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const fid = useId();
  const isNew = !initial;
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [storyIds, setStoryIds] = useState<string[]>(initial?.storyIds ?? []);
  const [publish, setPublish] = useState(initial?.status === "published");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const slug = initial?.slug ?? collectionSlug(title);
  const full = storyIds.length >= MAX_COLLECTION_STORIES;

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const included = new Set(storyIds);
    return stories
      .filter((s) => !included.has(s.id) && (s.title.toLowerCase().includes(q) || s.authorName.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [search, stories, storyIds]);

  const moveStory = (index: number, delta: number) =>
    setStoryIds((ids) => {
      const next = [...ids];
      const [id] = next.splice(index, 1);
      next.splice(index + delta, 0, id);
      return next;
    });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) return setError("Add a title.");
    if (!isValidCollectionSlug(slug)) return setError("The title needs some letters or numbers to make the web address.");
    if (description.trim().length > COLLECTION_DESCRIPTION_MAX) return setError(`Keep the description under ${COLLECTION_DESCRIPTION_MAX} characters.`);
    const value: StoryCollection = {
      slug,
      title,
      description,
      storyIds,
      order: initial?.order ?? nextOrder,
      status: publish ? "published" : "draft",
    };
    setSaving(true);
    try {
      if (isNew) await createCollection(value);
      else await updateCollection(value);
      onSaved(isNew ? `“${title.trim()}” was created${publish ? " and published" : " as a draft"}.` : `“${title.trim()}” was saved.`);
    } catch (err) {
      console.error(err);
      setError(
        err instanceof CollectionExistsError
          ? "A collection with this web address already exists. Choose a different title."
          : "The collection couldn't be saved. Please try again."
      );
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-6 bg-white rounded-2xl border border-gray-100 p-5 sm:p-6" aria-labelledby={`${fid}-heading`}>
      <h3 id={`${fid}-heading`} className="text-lg font-bold text-gray-900">
        {isNew ? "New collection" : `Edit “${initial.title}”`}
      </h3>

      <div>
        <label htmlFor={`${fid}-title`} className="block text-sm font-semibold text-gray-800">
          Title
        </label>
        <input
          id={`${fid}-title`}
          className={`${inputClass} mt-1`}
          maxLength={COLLECTION_TITLE_MAX}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          aria-describedby={`${fid}-slug`}
        />
        <p id={`${fid}-slug`} className="mt-1 text-xs text-gray-600">
          Web address: /collections/{slug || "…"}
          {!isNew && " (stays the same when the title changes, so links keep working)"}
        </p>
      </div>

      <div>
        <label htmlFor={`${fid}-desc`} className="block text-sm font-semibold text-gray-800">
          Description <span className="font-normal text-gray-600">(optional)</span>
        </label>
        <textarea
          id={`${fid}-desc`}
          className={`${inputClass} mt-1`}
          rows={3}
          maxLength={COLLECTION_DESCRIPTION_MAX}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-describedby={`${fid}-desc-hint`}
        />
        <p id={`${fid}-desc-hint`} className="mt-1 text-xs text-gray-600">
          A sentence or two on what connects these stories. {description.length}/{COLLECTION_DESCRIPTION_MAX}
        </p>
      </div>

      <fieldset>
        <legend className="text-sm font-semibold text-gray-800">
          Stories ({storyIds.length}/{MAX_COLLECTION_STORIES})
        </legend>
        {storyIds.length === 0 ? (
          <p className="mt-2 text-sm text-gray-600">No stories yet. Search below to add published stories.</p>
        ) : (
          <ol className="mt-2 space-y-2">
            {storyIds.map((id, i) => {
              const s = published.get(id);
              const label = s?.title ?? "A story that's no longer published";
              return (
                <li key={id} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-xl border border-gray-100 bg-gray-50">
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold ${s ? "text-gray-900" : "text-gray-600 italic"}`}>
                      {i + 1}. {label}
                    </p>
                    {s ? (
                      <p className="text-xs text-gray-600">by {s.authorName}</p>
                    ) : (
                      <p className="text-xs text-gray-600">Hidden from readers. Remove it, or keep it in case the story is restored.</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => moveStory(i, -1)} disabled={i === 0} aria-label={`Move ${label} up`} className={smallButton}>
                      ↑
                    </button>
                    <button type="button" onClick={() => moveStory(i, 1)} disabled={i === storyIds.length - 1} aria-label={`Move ${label} down`} className={smallButton}>
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => setStoryIds((ids) => ids.filter((x) => x !== id))}
                      aria-label={`Remove ${label}`}
                      className={`${smallButton} text-red-700`}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        <div className="mt-4">
          <label htmlFor={`${fid}-search`} className="block text-sm font-semibold text-gray-800">
            Add a story
          </label>
          <input
            id={`${fid}-search`}
            type="search"
            className={`${inputClass} mt-1`}
            placeholder="Search published stories by title or name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            disabled={full}
            aria-describedby={`${fid}-search-hint`}
          />
          <p id={`${fid}-search-hint`} className="mt-1 text-xs text-gray-600">
            {full ? `A collection can hold up to ${MAX_COLLECTION_STORIES} stories.` : "Only published stories can be added."}
          </p>
          {search.trim() && !full && (
            <ul className="mt-2 space-y-1" aria-live="polite" aria-label="Matching stories">
              {results.length === 0 ? (
                <li className="text-sm text-gray-600">No published stories match.</li>
              ) : (
                results.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50">
                    <span className="flex-1 min-w-0 text-sm text-gray-900">
                      {s.title} <span className="text-gray-600">· {s.authorName}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setStoryIds((ids) => (ids.includes(s.id) ? ids : [...ids, s.id]))}
                      aria-label={`Add ${s.title}`}
                      className={smallButton}
                    >
                      Add
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>
      </fieldset>

      <label className="flex items-start gap-3 text-sm text-gray-800">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
        <span>
          <span className="font-semibold">Published</span>
          <span className="block text-gray-600">Readers see it once it has at least one published story. Leave unticked to keep it as a draft.</span>
        </span>
      </label>

      <div aria-live="polite">{error && <p className="p-4 rounded-xl bg-red-50 border border-red-100 text-sm text-red-700">{error}</p>}</div>

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-60">
          {saving ? "Saving…" : isNew ? "Create collection" : "Save changes"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="px-5 py-2.5 rounded-xl bg-gray-100 text-gray-700 text-sm font-bold">
          Cancel
        </button>
      </div>
    </form>
  );
}
