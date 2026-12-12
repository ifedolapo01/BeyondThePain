import Link from "next/link";
import { formatDateRange, kindLabel, type Initiative, type Timing } from "@/lib/initiatives";

const TIMING_LABEL: Record<Timing, string> = {
  now: "Happening now",
  upcoming: "Coming up",
  ongoing: "Ongoing",
  past: "Past",
};

const TIMING_STYLE: Record<Timing, string> = {
  now: "bg-secondary/10 text-secondary-hover border-secondary/30",
  upcoming: "bg-accent/5 text-accent border-accent/20",
  ongoing: "bg-gray-100 text-gray-800 border-gray-200",
  past: "bg-gray-100 text-gray-700 border-gray-200",
};

/** One awareness initiative as a card linking to its page. No hooks: works on the server and in the browser. */
export default function InitiativeCard({
  initiative: i,
  timing,
  headingLevel = 3,
}: {
  initiative: Initiative;
  timing: Timing;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const dates = formatDateRange(i.startDate, i.endDate);
  return (
    <article className={`h-full flex flex-col p-6 rounded-2xl bg-white border shadow-sm border-gray-100`}>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${TIMING_STYLE[timing]}`}>{TIMING_LABEL[timing]}</span>
        <span className="text-xs font-medium text-gray-700 bg-gray-50 border border-gray-200 px-2.5 py-1 rounded-full">{kindLabel(i.kind)}</span>
      </div>
      <Heading className="text-xl font-bold text-gray-900 leading-snug">
        <Link href={`/awareness/${i.id}`} className="hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded">
          {i.title}
        </Link>
      </Heading>
      {(dates || i.location) && (
        <p className="mt-2 text-sm font-medium text-gray-800">
          {dates && <span>{dates}</span>}
          {dates && i.timeNote && <span> · {i.timeNote}</span>}
          {dates && i.location && <span aria-hidden="true"> · </span>}
          {i.location && <span>{i.location}</span>}
        </p>
      )}
      <p className="mt-3 text-gray-700 leading-relaxed">{i.summary}</p>
      {i.organiser && <p className="mt-3 text-sm text-gray-600">Organised by {i.organiser}</p>}
      <p className="mt-auto pt-4">
        <Link href={`/awareness/${i.id}`} className="text-sm font-semibold text-accent hover:underline" aria-label={`Details: ${i.title}`}>
          Details <span aria-hidden="true">→</span>
        </Link>
      </p>
    </article>
  );
}
