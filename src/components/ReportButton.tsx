"use client";

import { useEffect, useId, useState } from "react";
import { REPORT_REASONS, alreadyReported, rememberReported, sendReport, type ReportReasonId } from "@/lib/reports";

type Props = {
  targetPath: string;
  /** What is being reported, for screen readers: "story" or "comment by Ada". */
  what: string;
};

/** A quiet "Report" control that opens a short form inline. Reports go to moderators only. */
export default function ReportButton({ targetPath, what }: Props) {
  const fid = useId();
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReasonId | "">("");
  const [details, setDetails] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (alreadyReported(targetPath)) setState("sent");
  }, [targetPath]);

  if (state === "sent") {
    return (
      <p role="status" className="text-xs text-gray-600">
        Reported. Thank you: a moderator will look at it.
      </p>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) return;
    setState("sending");
    try {
      await sendReport(targetPath, reason, details);
      rememberReported(targetPath);
      setState("sent");
    } catch (err) {
      console.error("Report failed:", err);
      setState("error");
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        aria-controls={formId}
        aria-label={`Report this ${what}`}
        className="text-xs font-semibold text-gray-600 hover:text-red-700 underline-offset-2 hover:underline"
      >
        Report
      </button>
    );
  }

  return (
    <form id={formId} onSubmit={submit} className="mt-2 p-4 rounded-xl bg-gray-50 border border-gray-200 text-sm space-y-3 text-left">
      <fieldset>
        <legend className="font-semibold text-gray-900 mb-2">What&apos;s wrong with this {what}?</legend>
        <div className="space-y-1.5">
          {REPORT_REASONS.map((r) => (
            <label key={r.id} className="flex items-center gap-2 text-gray-800 cursor-pointer">
              <input type="radio" name={`${formId}-reason`} value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${fid}-1`} className="block text-gray-800">
        Anything else moderators should know? <span className="text-gray-600">(optional)</span>
        </label>
        <textarea id={`${fid}-1`}
          maxLength={500}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          className="mt-1 w-full p-2 bg-white border border-gray-200 rounded-lg h-20 resize-none focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none"
        />
      </div>
      <p className="text-xs text-gray-600">Only moderators see reports. We don&apos;t tell anyone who reported.</p>
      <div aria-live="assertive">
        {state === "error" && <p className="text-xs text-red-700">The report didn&apos;t send. Please try again.</p>}
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={!reason || state === "sending"} className="px-4 py-2 rounded-lg bg-gray-900 text-white text-xs font-bold disabled:opacity-50">
          {state === "sending" ? "Sending…" : "Send report"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg bg-white border border-gray-200 text-gray-700 text-xs font-bold">
          Cancel
        </button>
      </div>
    </form>
  );
}
