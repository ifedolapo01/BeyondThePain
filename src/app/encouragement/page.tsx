import type { Metadata } from "next";
import Link from "next/link";

import EncouragementForm from "@/components/EncouragementForm";
import ReportButton from "@/components/ReportButton";
import { getPublishedNotes } from "@/lib/encouragement-server";
import { formatDate } from "@/lib/stories";
import { contributorLabel } from "@/lib/taxonomy";

// Rendered on every request: approvals and removals show on the next view.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Encouragement wall · Beyond the Pain",
  description: "Short notes of hope, kindness and lessons learned from people whose lives have been touched by sickle cell.",
  alternates: { canonical: "/encouragement" },
};

export default async function EncouragementPage() {
  const notes = await getPublishedNotes();

  return (
    <div className="max-w-6xl mx-auto px-4 pt-8">
      <header className="max-w-2xl mx-auto text-center mb-12">
        <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-4">
          Encouragement <span className="text-accent">wall</span>
        </h1>
        <p className="text-lg text-gray-700 leading-relaxed">
          Short notes of hope, kindness and lessons learned, from warriors, families, friends, teachers and everyone
          whose life has been touched by sickle cell. A moderator reads every note before it appears.
        </p>
        <a href="#leave-a-note" className="inline-block mt-6 px-6 py-3 rounded-full bg-accent text-white font-semibold hover:bg-accent-hover lg:hidden">
          Leave a note
        </a>
      </header>

      <div className="lg:grid lg:grid-cols-3 lg:gap-10 lg:items-start">
        <section aria-labelledby="wall-heading" className="lg:col-span-2">
          <h2 id="wall-heading" className="sr-only">
            Notes from the community
          </h2>
          {notes.length === 0 ? (
            <div className="text-center py-16 px-6 rounded-2xl border border-dashed border-gray-300 bg-white">
              <p className="text-xl font-semibold text-gray-900">No notes on the wall yet</p>
              <p className="text-gray-700 mt-2">Yours could be the first. A few kind words can mean a lot to someone on a hard day.</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-gray-600 mb-4">
                {notes.length} {notes.length === 1 ? "note" : "notes"}, newest first
              </p>
              <ul className="sm:columns-2 gap-5 [&>li]:break-inside-avoid">
                {notes.map((n) => {
                  const date = formatDate(n.createdAtMs);
                  return (
                    <li key={n.id} id={`note-${n.id}`} className="mb-5 scroll-mt-28">
                      <figure className="p-6 rounded-2xl bg-white border border-gray-100 shadow-sm">
                        <blockquote className="font-serif text-lg leading-relaxed text-gray-900 whitespace-pre-line">{n.message}</blockquote>
                        <figcaption className="mt-4 text-sm text-gray-700">
                          <span className="font-semibold text-gray-900">{n.authorName}</span>
                          {n.contributorType && <span> · {contributorLabel(n.contributorType)}</span>}
                          {date && n.createdAtMs && (
                            <>
                              {" · "}
                              <time dateTime={new Date(n.createdAtMs).toISOString()}>{date}</time>
                            </>
                          )}
                        </figcaption>
                        <div className="mt-3">
                          <ReportButton targetPath={`encouragement/${n.id}`} what={`note by ${n.authorName}`} />
                        </div>
                      </figure>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <aside id="leave-a-note" aria-labelledby="leave-heading" className="mt-12 lg:mt-0 lg:sticky lg:top-28 scroll-mt-28">
          <h2 id="leave-heading" className="text-2xl font-bold text-gray-900 mb-2">
            Leave a note
          </h2>
          <p className="text-gray-700 mb-5">
            For someone having a hard day, a parent in a waiting room, a friend who doesn&apos;t know what to say. Want to share
            more? <Link href="/submit" className="text-accent underline">Tell your story</Link>.
          </p>
          <EncouragementForm />
        </aside>
      </div>
    </div>
  );
}
