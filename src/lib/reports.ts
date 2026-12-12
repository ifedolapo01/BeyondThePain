import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

// Must match the list in firestore.rules (match /reports).
export const REPORT_REASONS = [
  { id: "personal-info", label: "It shares someone's private details" },
  { id: "harmful", label: "It's hurtful, harassing or unsafe" },
  { id: "medical", label: "It gives risky medical advice" },
  { id: "spam", label: "It's spam or advertising" },
  { id: "other", label: "Something else" },
] as const;

export type ReportReasonId = (typeof REPORT_REASONS)[number]["id"];

export const reportReasonLabel = (id: string) => REPORT_REASONS.find((r) => r.id === id)?.label ?? id;

/** targetPath: "stories/{id}", "stories/{id}/comments/{commentId}" or "encouragement/{id}". */
export async function sendReport(targetPath: string, reason: ReportReasonId, details: string) {
  await setDoc(doc(collection(db, "reports")), {
    targetPath,
    reason,
    details: details.trim() || null,
    status: "open",
    createdAt: serverTimestamp(),
  });
}

const SENT_KEY = "btp_reported_v1";

/** Remembers locally what this browser has already reported, to avoid duplicates. */
export function alreadyReported(targetPath: string): boolean {
  try {
    return (JSON.parse(localStorage.getItem(SENT_KEY) ?? "[]") as string[]).includes(targetPath);
  } catch {
    return false;
  }
}

export function rememberReported(targetPath: string) {
  try {
    const list = JSON.parse(localStorage.getItem(SENT_KEY) ?? "[]") as string[];
    localStorage.setItem(SENT_KEY, JSON.stringify([...list.filter((p) => p !== targetPath), targetPath].slice(-200)));
  } catch {}
}
