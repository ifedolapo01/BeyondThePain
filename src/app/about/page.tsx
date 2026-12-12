import type { Metadata } from "next";
import Link from "next/link";
import MedicalDisclaimer from "@/components/MedicalDisclaimer";
import { CONTRIBUTOR_TYPES } from "@/lib/taxonomy";

export const metadata: Metadata = {
  title: "About | Beyond the Pain",
  description:
    "Beyond the Pain is a community for sickle cell warriors and everyone whose life has been touched by sickle cell.",
};

export default function AboutPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 pt-8 text-gray-800 leading-relaxed">
      <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-6">About Beyond the Pain</h1>

      <p className="text-xl mb-10">
        Beyond the Pain is a safe, welcoming space to share and understand what life with sickle cell is really like:
        from the people who live with it, and from everyone around them.
      </p>

      <section className="mb-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Why it exists</h2>
        <div className="space-y-4 text-lg">
          <p>For a long time, many of my experiences living with Sickle cell disease felt difficult to explain to others.</p>
          <p>
            This platform was created to bridge that gap to give people a way to share, listen and understand what life
            really feels like beyond the surface.
          </p>
          <p>Because sometimes, the most powerful way to create awareness is simply to listen.</p>
        </div>
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Who it&apos;s for</h2>
        <p className="mb-4">
          Sickle cell doesn&apos;t only affect the person who lives with it. Beyond the Pain welcomes everyone whose life
          it has touched:
        </p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
          {CONTRIBUTOR_TYPES.filter((t) => t.id !== "other").map((t) => (
            <li key={t.id} className="px-4 py-3 rounded-xl bg-white border border-gray-100">
              {t.plural}
            </li>
          ))}
        </ul>
        <p>…and anyone else who has experienced sickle cell through someone they know, or has something helpful to share.</p>
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">What you can do here</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>
            <Link href="/stories" className="text-accent underline">Read stories</Link> from different perspectives, filtered by
            topic or by who shared them.
          </li>
          <li>
            <Link href="/submit" className="text-accent underline">Share your own experience</Link>, with your name or
            anonymously. No account is needed.
          </li>
          <li>
            <Link href="/resources" className="text-accent underline">Find community tips and resources</Link>.
          </li>
          <li>Leave a supportive comment or reaction to let someone know their story reached you.</li>
        </ul>
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Keeping it safe</h2>
        <p>
          Every story and tip is read by a moderator before it is published. Please read our{" "}
          <Link href="/guidelines" className="text-accent underline">community guidelines</Link> and{" "}
          <Link href="/privacy" className="text-accent underline">privacy information</Link>.
        </p>
      </section>

      <MedicalDisclaimer />
    </div>
  );
}
