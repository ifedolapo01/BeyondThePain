"use client";

import { useCallback, useEffect, useState } from "react";
import { collection, doc, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { fetchPrompts, SUGGESTED_PROMPTS, type Prompt } from "@/lib/engagement";

const inputClass =
  "w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none";

const MIN_LENGTH = 5;
const MAX_LENGTH = 300;

/**
 * Create, edit, reorder and turn community writing prompts on or off. Prompts are
 * never deleted here: stories written in response to a prompt keep pointing at it,
 * so turning one off just stops it being offered.
 */
export default function PromptManager() {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [newText, setNewText] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPrompts(await fetchPrompts({ activeOnly: false }));
    } catch (e) {
      console.error(e);
      setError("Prompts couldn't be loaded.");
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

  const existingTexts = new Set(prompts.map((p) => p.text.trim().toLowerCase()));
  const missingSuggested = SUGGESTED_PROMPTS.filter((t) => !existingTexts.has(t.toLowerCase()));
  const nextOrder = () => Math.max(0, ...prompts.map((p) => p.order)) + 1;

  const addSuggested = () =>
    run(async () => {
      const batch = writeBatch(db);
      let order = nextOrder();
      missingSuggested.forEach((text) => batch.set(doc(collection(db, "prompts")), { text, active: true, order: order++ }));
      await batch.commit();
    }, "The suggested prompts couldn't be added.");

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    if (text.length < MIN_LENGTH) {
      setError(`Please write a prompt of at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (existingTexts.has(text.toLowerCase())) {
      setError("This prompt already exists.");
      return;
    }
    run(async () => {
      await setDoc(doc(collection(db, "prompts")), { text, active: true, order: nextOrder() });
      setNewText("");
    }, "The prompt couldn't be created.");
  };

  const saveEdit = (prompt: Prompt) =>
    run(async () => {
      const text = draft.trim();
      if (text.length < MIN_LENGTH) throw new Error("too short");
      await updateDoc(doc(db, "prompts", prompt.id), { text });
      setEditingId(null);
    }, `Changes couldn't be saved. A prompt needs at least ${MIN_LENGTH} characters.`);

  const toggleActive = (prompt: Prompt) =>
    run(() => updateDoc(doc(db, "prompts", prompt.id), { active: !prompt.active }), "The prompt couldn't be updated.");

  const move = (index: number, delta: number) => {
    if (!prompts[index + delta]) return;
    run(async () => {
      // Normalise orders to positions, then swap the two.
      const batch = writeBatch(db);
      prompts.forEach((p, i) => {
        const order = i === index ? index + delta + 1 : i === index + delta ? index + 1 : i + 1;
        if (p.order !== order) batch.update(doc(db, "prompts", p.id), { order });
      });
      await batch.commit();
    }, "The prompt couldn't be moved.");
  };

  if (loading) {
    return <p className="py-16 text-center text-gray-600">Loading prompts…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6">
        <h2 className="text-xl font-black text-gray-900 mb-1">Writing prompts</h2>
        <p className="text-sm text-gray-600 mb-4">
          The homepage shows one active prompt each day, and contributors can pick any active prompt when sharing a
          story. Turning a prompt off stops it being offered; stories that answered it keep the link.
        </p>
        {missingSuggested.length > 0 && (
          <button
            onClick={addSuggested}
            disabled={busy}
            className="px-5 py-2.5 rounded-xl bg-accent text-white text-sm font-bold hover:bg-accent-hover disabled:opacity-60"
          >
            {prompts.length === 0
              ? `Add the ${SUGGESTED_PROMPTS.length} suggested prompts`
              : "Add any missing suggested prompts"}
          </button>
        )}
      </div>

      <div aria-live="polite">
        {error && <p className="p-4 rounded-2xl bg-red-50 border border-red-100 text-sm text-red-700">{error}</p>}
      </div>

      {prompts.length === 0 ? (
        <p className="text-center text-gray-600 py-6">No prompts yet. The homepage prompt card stays hidden until you add one.</p>
      ) : (
        <ol className="space-y-3">
          {prompts.map((p, i) => (
            <li key={p.id} className={`bg-white rounded-2xl border p-4 ${p.active ? "border-gray-100" : "border-dashed border-gray-300 opacity-75"}`}>
              {editingId === p.id ? (
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-gray-700">
                    Prompt
                    <textarea className={`${inputClass} mt-1`} rows={2} maxLength={MAX_LENGTH} value={draft} onChange={(e) => setDraft(e.target.value)} />
                  </label>
                  <div className="flex gap-2">
                    <button onClick={() => saveEdit(p)} disabled={busy} className="px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold disabled:opacity-60">
                      Save
                    </button>
                    <button onClick={() => setEditingId(null)} className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <p className="flex-1 font-semibold text-gray-900">
                    {p.text}
                    {!p.active && <span className="ml-2 text-xs font-semibold text-gray-600">(off)</span>}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => move(i, -1)} disabled={busy || i === 0} aria-label={`Move prompt ${i + 1} up`} className="px-3 py-2 rounded-xl bg-gray-50 text-gray-700 text-xs font-bold disabled:opacity-40">
                      ↑
                    </button>
                    <button onClick={() => move(i, 1)} disabled={busy || i === prompts.length - 1} aria-label={`Move prompt ${i + 1} down`} className="px-3 py-2 rounded-xl bg-gray-50 text-gray-700 text-xs font-bold disabled:opacity-40">
                      ↓
                    </button>
                    <button
                      onClick={() => {
                        setEditingId(p.id);
                        setDraft(p.text);
                      }}
                      className="px-3 py-2 rounded-xl bg-gray-50 text-gray-700 text-xs font-bold"
                    >
                      Edit
                    </button>
                    <button onClick={() => toggleActive(p)} disabled={busy} className="px-3 py-2 rounded-xl border border-gray-200 text-gray-700 text-xs font-bold disabled:opacity-60">
                      {p.active ? "Turn off" : "Turn on"}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={create} className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-3">
        <h3 className="font-bold text-gray-900">Add a prompt</h3>
        <label className="block text-xs font-semibold text-gray-700">
          Prompt
          <textarea className={`${inputClass} mt-1`} rows={2} maxLength={MAX_LENGTH} value={newText} onChange={(e) => setNewText(e.target.value)} />
        </label>
        <button type="submit" disabled={busy || !newText.trim()} className="px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-50">
          Add prompt
        </button>
      </form>
    </div>
  );
}
