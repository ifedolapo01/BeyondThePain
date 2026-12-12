type Props = {
  /** "inline" sits inside page content; "compact" is a single line for tight spaces. */
  variant?: "inline" | "compact";
  className?: string;
};

export default function MedicalDisclaimer({ variant = "inline", className = "" }: Props) {
  if (variant === "compact") {
    return (
      <p className={`text-xs text-gray-600 leading-relaxed ${className}`}>
        Stories and community tips share personal experiences, not medical advice. Always talk to a
        qualified healthcare professional about your own care.
      </p>
    );
  }

  return (
    <aside
      aria-label="Medical information notice"
      className={`p-4 rounded-xl bg-sky-50 border border-sky-100 text-left ${className}`}
    >
      <p className="text-sm font-semibold text-sky-950 mb-1">Personal experience, not medical advice</p>
      <p className="text-sm text-sky-900 leading-relaxed">
        What people share here reflects their own experiences. It isn&apos;t a substitute for advice from a
        doctor, nurse or other qualified professional who knows your situation. If you are unwell or in
        a crisis, contact your healthcare team or local emergency services.
      </p>
    </aside>
  );
}
