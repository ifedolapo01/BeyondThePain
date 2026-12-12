"use client";

import { useCallback, useEffect, useState } from "react";
import { doc, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { fetchTopics } from "@/lib/stories";
import { SUGGESTED_TOPICS, TOPIC_ID_PATTERN, type Topic } from "@/lib/taxonomy";

const inputClass =
  "w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none";

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/**
 * Create, edit, reorder and (de)activate story topics. Topics are never deleted
 * from here: deactivating hides a topic from new submissions and filters while
 * keeping it on stories that already use it.
 */
export default function TopicManager() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", description: "" });
  const [newTopic, setNewTopic] = useState({ name: "", description: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTopics(await fetchTopics({ activeOnly: false }));
    } catch (e) {
      console.error(e);
      setError("Topics couldn't be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const run = async (action: () => Promise<void>, failure: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch (e) {
      console.error(e);
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  const addSuggested = () =>
    run(async () => {
      const existing = new Set(topics.map((t) => t.id));
      const batch = writeBatch(db);
      SUGGESTED_TOPICS.filter((t) => !existing.has(t.id)).forEach(({ id, ...t }) =>
        batch.set(doc(db, "topics", id), { ...t, active: true })
      );
      await batch.commit();
    }, "The suggested topics couldn't be added.");

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    const id = slugify(newTopic.name);
    if (!newTopic.name.trim() || !TOPIC_ID_PATTERN.test(id)) {
      setError("Please enter a topic name using letters or numbers.");
      return;
    }
    if (topics.some((t) => t.id === id)) {
      setError("A topic with this name already exists.");
      return;
    }
    const order = Math.max(0, ...topics.map((t) => t.order)) + 1;
    run(async () => {
      await setDoc(doc(db, "topics", id), {
        name: newTopic.name.trim(),
        description: newTopic.description.trim(),
        order,
        active: true,
      });
      setNewTopic({ name: "", description: "" });
    }, "The topic couldn't be created.");
  };

  const saveEdit = (topic: Topic) =>
    run(async () => {
      if (!draft.name.trim()) throw new Error("empty");
      await updateDoc(doc(db, "topics", topic.id), { name: draft.name.trim(), description: draft.description.trim() });
      setEditingId(null);
    }, "Changes couldn't be saved. A name is required.");

  const toggleActive = (topic: Topic) =>
    run(() => updateDoc(doc(db, "topics", topic.id), { active: !topic.active }), "The topic couldn't be updated.");

  const move = (index: number, delta: number) => {
    const other = topics[index + delta];
    const current = topics[index];
    if (!other) return;
    run(async () => {
      // Normalise orders to positions, then swap the two.
      const batch = writeBatch(db);
      topics.forEach((t, i) => {
        const order = i === index ? index + delta + 1 : i === index + delta ? index + 1 : i + 1;
        if (t.order !== order) batch.update(doc(db, "topics", t.id), { order });
      });
      await batch.commit();
    }, `"${current.name}" couldn't be moved.`);
  };

  if (loading) {
    return <p className="py-16 text-center text-gray-600">Loading topics…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6">
        <h2 className="text-xl font-black text-gray-900 mb-1">Story topics</h2>
        <p className="text-sm text-gray-600 mb-4">
          Contributors can choose a topic when sharing, and readers can filter by topic. Turning a topic off hides it
          from the form and filters; stories already tagged with it keep it.
        </p>
        {topics.length < SUGGESTED_TOPICS.length && (
          <button
            onClick={addSuggested}
            disabled={busy}
            className="px-5 py-2.5 rounded-xl bg-accent text-white text-sm font-bold hover:bg-accent-hover disabled:opacity-60"
          >
            {topics.length === 0 ? "Add the 11 suggested topics" : "Add any missing suggested topics"}
          </button>
        )}
      </div>

      <div aria-live="polite">
        {error && <p className="p-4 rounded-2xl bg-red-50 border border-red-100 text-sm text-red-700">{error}</p>}
      </div>

      {topics.length > 0 && (
        <ol className="space-y-3">
          {topics.map((t, i) => (
            <li key={t.id} className={`bg-white rounded-2xl border p-4 ${t.active ? "border-gray-100" : "border-dashed border-gray-300 opacity-75"}`}>
              {editingId === t.id ? (
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-gray-700">
                    Name
                    <input className={`${inputClass} mt-1`} maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                  </label>
                  <label className="block text-xs font-semibold text-gray-700">
                    Description
                    <input
                      className={`${inputClass} mt-1`}
                      maxLength={300}
                      value={draft.description}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    />
                  </label>
                  <div className="flex gap-2">
                    <button onClick={() => saveEdit(t)} disabled={busy} className="px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold disabled:opacity-60">
                      Save
                    </button>
                    <button onClick={() => setEditingId(null)} className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1">
                    <p className="font-bold text-gray-900">
                      {t.name}
                      {!t.active && <span className="ml-2 text-xs font-semibold text-gray-600">(off)</span>}
                    </p>
                    {t.description && <p className="text-sm text-gray-600">{t.description}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => move(i, -1)} disabled={busy || i === 0} aria-label={`Move ${t.name} up`} className="px-3 py-2 rounded-xl bg-gray-50 text-gray-700 text-xs font-bold disabled:opacity-40">
                      ↑
                    </button>
                    <button onClick={() => move(i, 1)} disabled={busy || i === topics.length - 1} aria-label={`Move ${t.name} down`} className="px-3 py-2 rounded-xl bg-gray-50 text-gray-700 text-xs font-bold disabled:opacity-40">
                      ↓
                    </button>
                    <button
                      onClick={() => {
                        setEditingId(t.id);
                        setDraft({ name: t.name, description: t.description });
                      }}
                      className="px-3 py-2 rounded-xl bg-gray-50 text-gray-700 text-xs font-bold"
                    >
                      Edit
                    </button>
                    <button onClick={() => toggleActive(t)} disabled={busy} className="px-3 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold disabled:opacity-60">
                      {t.active ? "Turn off" : "Turn on"}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={create} className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-3">
        <h3 className="font-bold text-gray-900">Add a topic</h3>
        <label className="block text-xs font-semibold text-gray-700">
          Name
          <input className={`${inputClass} mt-1`} maxLength={80} value={newTopic.name} onChange={(e) => setNewTopic({ ...newTopic, name: e.target.value })} />
        </label>
        <label className="block text-xs font-semibold text-gray-700">
          Description <span className="font-normal">(optional)</span>
          <input
            className={`${inputClass} mt-1`}
            maxLength={300}
            value={newTopic.description}
            onChange={(e) => setNewTopic({ ...newTopic, description: e.target.value })}
          />
        </label>
        <button type="submit" disabled={busy || !newTopic.name.trim()} className="px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-50">
          Add topic
        </button>
      </form>
    </div>
  );
}
