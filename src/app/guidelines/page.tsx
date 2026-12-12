import type { Metadata } from "next";
import Link from "next/link";
import MedicalDisclaimer from "@/components/MedicalDisclaimer";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Community Guidelines | Beyond the Pain",
  description:
    "How we keep Beyond the Pain a respectful, safe and supportive space for everyone touched by sickle cell.",
};

const GUIDELINES = [
  {
    title: "Everyone's experience counts",
    body: "Beyond the Pain is for sickle cell warriors and for everyone whose life has been touched by sickle cell: parents, caregivers, family, friends, partners, classmates, teachers, healthcare professionals and advocates. You don't need to have sickle cell to belong here.",
  },
  {
    title: "Be kind and respectful",
    body: "Respond to others the way you would want to be treated when sharing something personal. Disagreement is fine; insults, mockery, harassment and demeaning language are not.",
  },
  {
    title: "Respect different journeys",
    body: "Sickle cell affects people in very different ways. Someone else's experience may not match yours, and that doesn't make either one less real. Not every story has a happy ending, and it doesn't need one.",
  },
  {
    title: "No discrimination or stigma",
    body: "We don't allow content that discriminates against or stigmatises anyone because of their health, race, ethnicity, nationality, religion, gender, sexuality, disability or any other part of who they are.",
  },
  {
    title: "Protect privacy: yours and others'",
    body: "Don't share anyone else's name, photo, contact details or medical information without their permission. Think about what you share about yourself, too: you can always post anonymously.",
  },
  {
    title: "Respect anonymous contributors",
    body: "Never try to work out or reveal who wrote an anonymous story or comment.",
  },
  {
    title: "Share experiences, not prescriptions",
    body: "It's welcome to share what helped you. Please don't present it as medical advice, tell others to start or stop a treatment, or share claims that could put someone's health at risk. Content like this will be removed.",
  },
  {
    title: "Share responsibly",
    body: "Some experiences are painful to write and to read. If your story includes difficult details, consider mentioning that near the start so readers can prepare.",
  },
];

export default function GuidelinesPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 pt-8">
      <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-4">Community Guidelines</h1>
      <p className="text-lg text-gray-700 leading-relaxed mb-10">
        Beyond the Pain is a place to share, listen and understand. These guidelines help keep it safe and
        supportive for everyone.
      </p>

      <ol className="space-y-6 mb-12">
        {GUIDELINES.map((g, i) => (
          <li key={g.title} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-2">
              <span className="text-accent mr-2">{i + 1}.</span>
              {g.title}
            </h2>
            <p className="text-gray-700 leading-relaxed">{g.body}</p>
          </li>
        ))}
      </ol>

      <section className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">How moderation works</h2>
        <ul className="list-disc pl-6 space-y-2 text-gray-700 leading-relaxed">
          <li>Every story and community tip is read by a moderator before it is published.</li>
          <li>Comments appear straight away, and moderators remove any that break these guidelines.</li>
          <li>
            We may decline or remove content that breaks these guidelines. Moderation decisions are
            recorded so they can be reviewed.
          </li>
          {SITE.contactEmail && (
            <li>
              To report something or ask about a decision, email{" "}
              <a className="underline text-accent" href={`mailto:${SITE.contactEmail}`}>
                {SITE.contactEmail}
              </a>
              .
            </li>
          )}
        </ul>
      </section>

      <MedicalDisclaimer className="mb-10" />

      <p className="text-gray-700">
        See also our <Link href="/privacy" className="underline text-accent">privacy information</Link>.
      </p>
    </div>
  );
}
