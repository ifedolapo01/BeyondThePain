"use client";

import { useId, useState } from "react";
import SubmissionConsent from "@/components/SubmissionConsent";
import SubmissionTrackingNote from "@/components/SubmissionTrackingNote";
import { NOTE_MAX, NOTE_MIN, sendEncouragement } from "@/lib/encouragement";
import { describeSubmitError } from "@/lib/media";
import { CONTRIBUTOR_TYPES, type ContributorTypeId } from "@/lib/taxonomy";

const EMPTY = { message: "", authorName: "", contributorType: "" as ContributorTypeId | "" };

const fieldClass =
  "w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all";

/** "Leave a note": a short message of encouragement, sent for review. */
export default function EncouragementForm() {
  const id = useId();
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ tracked: boolean } | null>(null);

  const length = form.message.trim().length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setError(null);
    if (length < NOTE_MIN) return setError(`Please write at least ${NOTE_MIN} characters.`);
    if (length > NOTE_MAX) return setError(`Please keep your note to ${NOTE_MAX} characters.`);
    if (!consent) return setError("Please confirm the agreement above the button.");
    if (!navigator.onLine) return setError("You appear to be offline. Your note is still here: reconnect and try again.");

    setSending(true);
    try {
      const tracked = await sendEncouragement(form);
      setSent({ tracked });
    } catch (err) {
      console.error("Couldn't send note:", err);
      setError(describeSubmitError(err));
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div role="status" className="p-6 rounded-2xl bg-white border border-gray-100 shadow-sm text-center">
        <h3 className="text-xl font-bold text-gray-900 mb-2">Thank you for your kind words</h3>
        <p className="text-gray-700 mb-4">
          Your note is <strong>waiting for review</strong>. It will appear on the wall once a moderator has read it.
        </p>
        <SubmissionTrackingNote tracked={sent.tracked} />
        <button
          type="button"
          onClick={() => {
            setForm(EMPTY);
            setConsent(false);
            setSent(null);
          }}
          className="px-6 py-2.5 rounded-full bg-accent text-white hover:bg-accent-hover font-medium"
        >
          Write another note
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5 bg-white p-6 sm:p-8 rounded-2xl border border-gray-100 shadow-sm">
      <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/70 text-sm text-amber-950 leading-relaxed">
        <p className="font-semibold">A few things to keep in mind</p>
        <ul className="list-disc pl-5 mt-1 space-y-0.5">
          <li>Share hope, kindness or something you&apos;ve learned. It doesn&apos;t have to be cheerful to be encouraging.</li>
          <li>Please don&apos;t give medical advice. For that, the resource library and health professionals are the right place.</li>
          <li>Leave out full names, contact details and anything that could identify someone.</li>
        </ul>
      </div>

      <div>
        <label htmlFor={`${id}-message`} className="block text-sm font-medium text-gray-800 mb-1">
          Your note
        </label>
        <textarea
          id={`${id}-message`}
          required
          maxLength={NOTE_MAX}
          aria-describedby={`${id}-count`}
          placeholder="e.g. To anyone in hospital tonight: you are stronger than you feel right now."
          className={`${fieldClass} h-32 resize-none`}
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
        />
        <p id={`${id}-count`} className="mt-1 text-xs text-gray-600 text-right tabular-nums">
          {length} / {NOTE_MAX}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor={`${id}-name`} className="block text-sm font-medium text-gray-800 mb-1">
            Name <span className="text-gray-600 font-normal">(optional)</span>
          </label>
          <input
            id={`${id}-name`}
            type="text"
            maxLength={80}
            autoComplete="off"
            placeholder="First name or leave blank"
            className={fieldClass}
            value={form.authorName}
            onChange={(e) => setForm({ ...form, authorName: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor={`${id}-perspective`} className="block text-sm font-medium text-gray-800 mb-1">
            You are… <span className="text-gray-600 font-normal">(optional)</span>
          </label>
          <select
            id={`${id}-perspective`}
            className={`${fieldClass} cursor-pointer`}
            value={form.contributorType}
            onChange={(e) => setForm({ ...form, contributorType: e.target.value as ContributorTypeId | "" })}
          >
            <option value="">Prefer not to say</option>
            {CONTRIBUTOR_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <SubmissionConsent
        publicItems={["your note", "the name you enter", "who you are, if you choose"]}
        checked={consent}
        mentionsMedia={false}
        onChange={setConsent}
      />

      <div aria-live="assertive">
        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">{error}</p>}
      </div>

      <button
        type="submit"
        disabled={sending}
        className="w-full py-3.5 rounded-xl bg-accent text-white hover:bg-accent-hover font-semibold text-lg shadow-sm disabled:opacity-70 disabled:cursor-not-allowed"
      >
        {sending ? "Sending…" : "Send for review"}
      </button>
    </form>
  );
}
