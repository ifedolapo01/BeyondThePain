"use client";

import { useState } from "react";
import { collection, doc, serverTimestamp } from "firebase/firestore";
import { submitWithTracking } from "@/lib/submissions";
import SubmissionTrackingNote from "@/components/SubmissionTrackingNote";
import { db } from "@/lib/firebase";
import { describeSubmitError } from "@/lib/media";
import { STATUS } from "@/lib/moderation";
import { LIBRARY_CATEGORIES } from "@/lib/library";

const EMPTY = { title: "", url: "", source: "", category: "", note: "", authorName: "" };

const inputClass =
  "w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-secondary/20 focus:border-secondary outline-none transition-all";

/**
 * Lets anyone suggest a resource for the curated library. Suggestions go to a
 * private admin queue and are never published on their own: an admin checks the
 * source and writes the library entry themselves.
 */
export default function ResourceSuggestionForm() {
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [tracked, setTracked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const url = form.url.trim();
    if (!form.title.trim() || !form.note.trim()) {
      setError("Please add the resource's name and a sentence about why it helps.");
      return;
    }
    if (url && !/^https?:\/\/\S+$/.test(url)) {
      setError("Please enter the full web address, starting with https://");
      return;
    }
    if (!consent) {
      setError("Please confirm the agreement at the bottom of the form.");
      return;
    }
    if (!navigator.onLine) {
      setError("You appear to be offline. Your suggestion is still here: reconnect and try again.");
      return;
    }

    setSubmitting(true);
    try {
      const ref = doc(collection(db, "resourceSuggestions"));
      const tracked = await submitWithTracking("suggestion", ref, {
        title: form.title.trim(),
        url: url || null,
        source: form.source.trim() || null,
        category: form.category || null,
        note: form.note.trim(),
        authorName: form.authorName.trim() || null,
        status: STATUS.pending,
        consentGiven: true,
        createdAt: serverTimestamp(),
      }, form.title.trim());
      setTracked(tracked);
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Error sending suggestion:", err);
      setError(describeSubmitError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div role="status" className="max-w-xl mx-auto p-8 rounded-2xl bg-white border border-gray-100 shadow-sm text-center">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Thank you for the suggestion</h2>
        <p className="text-gray-700 mb-6">
          Our team will look at the source and decide whether to add it to the library. Suggestions aren&apos;t
          published as they are, and we can&apos;t reply individually.
        </p>
        <SubmissionTrackingNote tracked={tracked} />
        <button
          onClick={() => {
            setForm(EMPTY);
            setConsent(false);
            setSubmitted(false);
          }}
          className="px-6 py-2.5 rounded-full bg-secondary text-white hover:opacity-90 font-medium shadow-sm"
        >
          Suggest another resource
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6 max-w-xl mx-auto bg-white p-8 rounded-2xl border border-gray-100 shadow-sm">
      <p className="text-sm text-gray-700 leading-relaxed">
        Found a leaflet, website, organisation or video that helped? Tell us about it. Only our moderators see
        suggestions. If it&apos;s a good fit and comes from a source we can identify, we&apos;ll add it to the library.
      </p>

      <div>
        <label htmlFor="suggest-title" className="block text-sm font-medium text-gray-700 mb-1">
          Name of the resource
        </label>
        <input id="suggest-title" type="text" maxLength={200} className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </div>

      <div>
        <label htmlFor="suggest-url" className="block text-sm font-medium text-gray-700 mb-1">
          Web address <span className="text-gray-600 font-normal">(optional)</span>
        </label>
        <input
          id="suggest-url"
          type="url"
          inputMode="url"
          maxLength={2000}
          placeholder="https://"
          className={inputClass}
          value={form.url}
          onChange={(e) => setForm({ ...form, url: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="suggest-source" className="block text-sm font-medium text-gray-700 mb-1">
            Who publishes it <span className="text-gray-600 font-normal">(optional)</span>
          </label>
          <input
            id="suggest-source"
            type="text"
            maxLength={150}
            placeholder="e.g. a charity or hospital"
            className={inputClass}
            value={form.source}
            onChange={(e) => setForm({ ...form, source: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="suggest-category" className="block text-sm font-medium text-gray-700 mb-1">
            Category <span className="text-gray-600 font-normal">(optional)</span>
          </label>
          <select id="suggest-category" className={`${inputClass} cursor-pointer`} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            <option value="">Not sure</option>
            {LIBRARY_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="suggest-note" className="block text-sm font-medium text-gray-700 mb-1">
          Why is it helpful?
        </label>
        <textarea
          id="suggest-note"
          maxLength={1000}
          className={`${inputClass} h-32 resize-none`}
          value={form.note}
          onChange={(e) => setForm({ ...form, note: e.target.value })}
        />
      </div>

      <div>
        <label htmlFor="suggest-name" className="block text-sm font-medium text-gray-700 mb-1">
          Your name <span className="text-gray-600 font-normal">(optional, only moderators see it)</span>
        </label>
        <input id="suggest-name" type="text" maxLength={80} className={inputClass} value={form.authorName} onChange={(e) => setForm({ ...form, authorName: e.target.value })} />
      </div>

      <label className="flex items-start gap-3 p-4 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-800 cursor-pointer">
        <input type="checkbox" className="mt-1 w-4 h-4 accent-secondary" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          I understand that only moderators see this suggestion, that it may or may not be added, and that if it is, our
          team writes the library entry. Please don&apos;t include anyone&apos;s private details.
        </span>
      </label>

      <div aria-live="assertive">
        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">{error}</p>}
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 rounded-xl bg-secondary text-white hover:opacity-90 transition-opacity font-medium text-lg shadow-sm disabled:opacity-70 disabled:cursor-not-allowed"
      >
        {submitting ? "Sending..." : "Send suggestion"}
      </button>
    </form>
  );
}
