import Link from "next/link";

/** Shown after a submission: where to follow its progress, if this browser can. */
export default function SubmissionTrackingNote({ tracked }: { tracked: boolean }) {
  if (!tracked) return null;
  return (
    <p className="text-sm text-gray-700 mb-6">
      You can check its progress any time on{" "}
      <Link href="/my-submissions" className="font-semibold underline">
        My submissions
      </Link>{" "}
      in this browser.
    </p>
  );
}
