import Link from "next/link";

type Props = {
  /** What will be shown publicly once approved, e.g. ["your title", "your story"]. */
  publicItems: string[];
  checked: boolean;
  onChange: (checked: boolean) => void;
  accent?: "accent" | "secondary";
  /** Whether the form offers photo/video uploads (and so needs the metadata notice). */
  mentionsMedia?: boolean;
};

/**
 * Explains, before submission, exactly what becomes public and how review works,
 * and collects the contributor's explicit consent.
 */
export default function SubmissionConsent({ publicItems, checked, onChange, accent = "accent", mentionsMedia = true }: Props) {
  const ring = accent === "accent" ? "accent-accent focus-visible:ring-accent" : "accent-secondary focus-visible:ring-secondary";

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-700 leading-relaxed">
        <p className="font-semibold text-gray-900 mb-2">Before you send</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            A moderator reads every submission first. Nothing appears on the site until it has been
            approved.
          </li>
          <li>Once approved, these will be public: {publicItems.join(", ")}.</li>
          <li>
            Leave the name blank to appear as <strong>Anonymous</strong>. We don&apos;t ask for your
            email or an account.
          </li>
          {mentionsMedia && <li>
            Photos are cleaned before upload: location data and camera details are removed. Videos
            are shared as they are, so please check them for anything identifying.
          </li>}
        </ul>
        <p className="mt-2">
          Read the{" "}
          <Link href="/guidelines" className="underline font-medium text-gray-900" target="_blank">
            community guidelines
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline font-medium text-gray-900" target="_blank">
            privacy information
          </Link>
          .
        </p>
      </div>

      <label className="flex items-start gap-3 cursor-pointer text-sm text-gray-800">
        <input
          type="checkbox"
          required
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className={`mt-0.5 h-5 w-5 shrink-0 rounded border-gray-300 focus-visible:ring-2 ${ring}`}
        />
        <span>
          I agree to the community guidelines, I&apos;m sharing my own experience (or have permission
          to share someone else&apos;s), and I&apos;m happy for this to be published once approved.
        </span>
      </label>
    </div>
  );
}
