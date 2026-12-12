// Awareness initiatives: campaigns, events, awareness days, educational
// initiatives and partnerships that admins highlight. Stored in
// `initiatives/{autoId}`. Limits here match firestore.rules.
// Pure module (no Firebase imports) so it can be unit-tested and used anywhere.

export const INITIATIVE_KINDS = [
  { id: "campaign", label: "Awareness campaign", plural: "Campaigns" },
  { id: "event", label: "Community event", plural: "Events" },
  { id: "awareness-day", label: "Awareness day", plural: "Awareness days" },
  { id: "education", label: "Educational initiative", plural: "Education" },
  { id: "partnership", label: "Community partnership", plural: "Partnerships" },
] as const;

export type InitiativeKind = (typeof INITIATIVE_KINDS)[number]["id"];
export const INITIATIVE_KIND_IDS: InitiativeKind[] = INITIATIVE_KINDS.map((k) => k.id);

export const LIMITS = { title: 120, summary: 300, details: 3000, timeNote: 80, location: 200, organiser: 120, link: 500 } as const;

export interface Initiative {
  id: string;
  kind: InitiativeKind;
  title: string;
  summary: string;
  details: string;
  /** YYYY-MM-DD, or null for something without dates (e.g. a standing partnership). */
  startDate: string | null;
  /** YYYY-MM-DD on or after startDate, or null for a single day. */
  endDate: string | null;
  /** Free text such as "6pm–8pm WAT". */
  timeNote: string;
  /** Free text: a place, or "Online". */
  location: string;
  /** Who runs it: an organisation, partner or the Beyond the Pain team. */
  organiser: string;
  /** https:// link for more information or to register. */
  link: string;
  status: "draft" | "published";
  /** Shown on the homepage while it's current or upcoming. */
  featured: boolean;
}

export function kindLabel(kind: InitiativeKind): string {
  return INITIATIVE_KINDS.find((k) => k.id === kind)?.label ?? "Initiative";
}

export function isInitiativeKind(v: unknown): v is InitiativeKind {
  return typeof v === "string" && (INITIATIVE_KIND_IDS as string[]).includes(v);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar date in YYYY-MM-DD form (rejects 2027-02-30). */
export function isIsoDate(v: unknown): v is string {
  if (typeof v !== "string" || !DATE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function isHttpsLink(v: string): boolean {
  if (!/^https:\/\/\S+$/.test(v) || v.length > LIMITS.link) return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

/** Today's date (UTC) as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export type Timing = "now" | "upcoming" | "ongoing" | "past";

/**
 * Where an initiative sits relative to today:
 * - "ongoing": no dates (a standing campaign or partnership)
 * - "upcoming": starts after today
 * - "now": today is between its start and end (inclusive)
 * - "past": ended before today
 */
export function timingOf(i: Pick<Initiative, "startDate" | "endDate">, today: string): Timing {
  if (!i.startDate) return "ongoing";
  const end = i.endDate ?? i.startDate;
  if (end < today) return "past";
  if (i.startDate > today) return "upcoming";
  return "now";
}

export interface GroupedInitiatives<T> {
  now: T[];
  upcoming: T[];
  ongoing: T[];
  past: T[];
}

/** Splits initiatives by timing: current and upcoming soonest first, past most recent first. */
export function groupByTiming<T extends Pick<Initiative, "startDate" | "endDate" | "title">>(items: T[], today: string): GroupedInitiatives<T> {
  const g: GroupedInitiatives<T> = { now: [], upcoming: [], ongoing: [], past: [] };
  for (const i of items) g[timingOf(i, today)].push(i);
  const endOf = (i: T) => i.endDate ?? i.startDate ?? "";
  g.now.sort((a, b) => endOf(a).localeCompare(endOf(b)) || a.title.localeCompare(b.title));
  g.upcoming.sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? "") || a.title.localeCompare(b.title));
  g.ongoing.sort((a, b) => a.title.localeCompare(b.title));
  g.past.sort((a, b) => endOf(b).localeCompare(endOf(a)) || a.title.localeCompare(b.title));
  return g;
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts });
const dayMonthYear = fmt({ day: "numeric", month: "long", year: "numeric" });
const dayMonth = fmt({ day: "numeric", month: "long" });
const day = fmt({ day: "numeric" });
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** "19 June 2027", "1–30 September 2027", "28 August – 3 September 2027", "30 December 2027 – 2 January 2028". */
export function formatDateRange(startDate: string | null, endDate: string | null): string | null {
  if (!startDate || !isIsoDate(startDate)) return null;
  const s = utc(startDate);
  if (!endDate || endDate === startDate || !isIsoDate(endDate)) return dayMonthYear.format(s);
  const e = utc(endDate);
  if (startDate.slice(0, 4) !== endDate.slice(0, 4)) return `${dayMonthYear.format(s)} – ${dayMonthYear.format(e)}`;
  if (startDate.slice(0, 7) !== endDate.slice(0, 7)) return `${dayMonth.format(s)} – ${dayMonthYear.format(e)}`;
  return `${day.format(s)}–${dayMonthYear.format(e)}`;
}

// ---------- calendar (.ics) ----------

function icsEscape(v: string): string {
  return v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds a content line to 75 octets, as RFC 5545 requires, without splitting a UTF-8 character. */
function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

const compact = (iso: string) => iso.replace(/-/g, "");
function nextDay(iso: string): string {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** An all-day calendar entry for a dated initiative, or null when it has no dates. */
export function initiativeIcs(i: Initiative, pageUrl: string, now: Date = new Date()): string | null {
  if (!i.startDate || !isIsoDate(i.startDate)) return null;
  const end = i.endDate && isIsoDate(i.endDate) ? i.endDate : i.startDate;
  const description = [i.summary, i.timeNote && `Time: ${i.timeNote}`, i.organiser && `Organised by ${i.organiser}`, `More: ${i.link || pageUrl}`]
    .filter(Boolean)
    .join("\n");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Beyond the Pain//Awareness//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${i.id}@beyondthepain`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(i.startDate)}`,
    `DTEND;VALUE=DATE:${compact(nextDay(end))}`,
    `SUMMARY:${icsEscape(i.title)}`,
    `DESCRIPTION:${icsEscape(description)}`,
    ...(i.location ? [`LOCATION:${icsEscape(i.location)}`] : []),
    `URL:${pageUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Builds an Initiative from raw Firestore fields (browser or server), tolerating missing values. */
export function initiativeFrom(id: string, d: Record<string, unknown>): Initiative {
  const text = (k: string) => (typeof d[k] === "string" ? (d[k] as string) : "");
  const date = (k: string) => (isIsoDate(d[k]) ? (d[k] as string) : null);
  const startDate = date("startDate");
  const endDate = startDate ? date("endDate") : null;
  return {
    id,
    kind: isInitiativeKind(d.kind) ? d.kind : "campaign",
    title: text("title") || "Untitled",
    summary: text("summary"),
    details: text("details"),
    startDate,
    endDate: endDate && endDate >= startDate! ? endDate : null,
    timeNote: text("timeNote"),
    location: text("location"),
    organiser: text("organiser"),
    link: text("link"),
    status: d.status === "published" ? "published" : "draft",
    featured: d.featured === true,
  };
}
