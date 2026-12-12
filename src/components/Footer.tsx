import Link from "next/link";
import MedicalDisclaimer from "@/components/MedicalDisclaimer";

const LINKS = [
  { href: "/stories", label: "Stories" },
  { href: "/collections", label: "Collections" },
  { href: "/encouragement", label: "Encouragement wall" },
  { href: "/awareness", label: "Awareness and events" },
  { href: "/resources", label: "Resources" },
  { href: "/submit", label: "Share your story" },
  { href: "/my-submissions", label: "My submissions" },
  { href: "/saved", label: "Saved" },
  { href: "/guidelines", label: "Community guidelines" },
  { href: "/privacy", label: "Privacy" },
];

export default function Footer() {
  return (
    <footer className="border-t border-gray-200 bg-white">
      <div className="max-w-5xl mx-auto px-6 py-10 flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="max-w-sm">
            <p className="font-bold text-accent text-lg">Beyond the Pain</p>
            <p className="text-sm text-gray-700 mt-1">
              A community for everyone whose life has been touched by sickle cell.
            </p>
          </div>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-gray-700 hover:text-accent underline-offset-4 hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <MedicalDisclaimer variant="compact" />
        <p className="text-xs text-gray-600">© {new Date().getFullYear()} Beyond the Pain</p>
      </div>
    </footer>
  );
}
