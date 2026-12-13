import { collection, doc, query, where } from "firebase/firestore";
import { getDocsOnline, getDocOnline } from "@/lib/firestore-read";
import { db } from "@/lib/firebase";

// The curated resource library. Entries are written by admins only; the public can
// suggest one (resourceSuggestions), and suggestions never publish on their own.
// These lists must stay in step with firestore.rules (match /library and
// match /resourceSuggestions).

export const LIBRARY_CATEGORIES = [
  { id: "understanding", label: "Understanding Sickle Cell" },
  { id: "warriors", label: "Resources for Warriors" },
  { id: "parents-caregivers", label: "Parents and Caregivers" },
  { id: "schools", label: "Schools, Teachers and Classmates" },
  { id: "mental-health", label: "Mental and Emotional Support" },
  { id: "work-career", label: "Workplace and Career Support" },
  { id: "emergency", label: "Emergency Preparedness" },
  { id: "organisations", label: "Support Organisations" },
  { id: "research", label: "Research and Educational Materials" },
  { id: "advocacy", label: "Awareness and Advocacy" },
] as const;

export const LIBRARY_AUDIENCES = [
  { id: "warriors", label: "Sickle cell warriors" },
  { id: "parents-caregivers", label: "Parents and caregivers" },
  { id: "family-friends", label: "Family and friends" },
  { id: "schools", label: "Teachers and schools" },
  { id: "employers", label: "Employers and colleagues" },
  { id: "healthcare", label: "Healthcare professionals" },
  { id: "everyone", label: "Everyone" },
] as const;

export const LIBRARY_TYPES = [
  { id: "guide", label: "Guide or article" },
  { id: "video", label: "Video" },
  { id: "document", label: "Downloadable document" },
  { id: "website", label: "Website" },
  { id: "organisation", label: "Organisation" },
  { id: "helpline", label: "Helpline or service" },
  { id: "research", label: "Research paper" },
] as const;

/** What kind of information an entry is, shown on every card so readers can weigh it. */
export const LIBRARY_NATURES = [
  {
    id: "education",
    label: "General education",
    description: "Background information to help you understand sickle cell. Not advice about your own care.",
  },
  {
    id: "clinical",
    label: "Professional medical guidance",
    description: "Published by healthcare professionals or bodies. Talk to your own care team before acting on it.",
  },
  {
    id: "support",
    label: "Support service",
    description: "An organisation or service that offers help, community or advocacy.",
  },
] as const;

export type LibraryCategoryId = (typeof LIBRARY_CATEGORIES)[number]["id"];
export type LibraryAudienceId = (typeof LIBRARY_AUDIENCES)[number]["id"];
export type LibraryTypeId = (typeof LIBRARY_TYPES)[number]["id"];
export type LibraryNatureId = (typeof LIBRARY_NATURES)[number]["id"];

export interface LibraryItem {
  id: string;
  title: string;
  description: string;
  category: LibraryCategoryId;
  audiences: LibraryAudienceId[];
  type: LibraryTypeId;
  nature: LibraryNatureId;
  source: string;
  url: string;
  publishedOn: string | null; // YYYY-MM-DD
  lastReviewedOn: string | null; // YYYY-MM-DD
  featured: boolean;
  status: "published" | "archived";
  createdAtMs: number | null;
}

const labelOf = (list: readonly { id: string; label: string }[], id: string) =>
  list.find((x) => x.id === id)?.label ?? id;
export const categoryLabel = (id: string) => labelOf(LIBRARY_CATEGORIES, id);
export const audienceLabel = (id: string) => labelOf(LIBRARY_AUDIENCES, id);
export const typeLabel = (id: string) => labelOf(LIBRARY_TYPES, id);
export const natureOf = (id: string) => LIBRARY_NATURES.find((n) => n.id === id) ?? LIBRARY_NATURES[0];

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const isHttpsUrl = (u: string) => /^https:\/\/[^\s]+$/.test(u) && u.length <= 2000;

/** Formats a stored YYYY-MM-DD date for display without time-zone drift. */
export function formatDay(day: string | null): string | null {
  if (!day || !DATE_PATTERN.test(day)) return null;
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Shows the host name of an external link, e.g. "www.example.org". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toLibraryItem(id: string, d: Record<string, any>): LibraryItem {
  return {
    id,
    title: d.title ?? "",
    description: d.description ?? "",
    category: d.category,
    audiences: Array.isArray(d.audiences) ? d.audiences : [],
    type: d.type,
    nature: d.nature,
    source: d.source ?? "",
    url: d.url ?? "",
    publishedOn: d.publishedOn ?? null,
    lastReviewedOn: d.lastReviewedOn ?? null,
    featured: d.featured === true,
    status: d.status === "archived" ? "archived" : "published",
    createdAtMs: d.createdAt?.toMillis?.() ?? null,
  };
}

const newestFirst = (a: LibraryItem, b: LibraryItem) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);

/** All published library entries, newest first. The library is curated, so it stays small. */
export async function fetchPublishedLibrary(): Promise<LibraryItem[]> {
  const snap = await getDocsOnline(query(collection(db, "library"), where("status", "==", "published")));
  return snap.docs.map((d) => toLibraryItem(d.id, d.data())).sort(newestFirst);
}

/** Every library entry, including archived ones. Admins only (enforced by the rules). */
export async function fetchAllLibrary(): Promise<LibraryItem[]> {
  const snap = await getDocsOnline(collection(db, "library"));
  return snap.docs.map((d) => toLibraryItem(d.id, d.data())).sort(newestFirst);
}

/**
 * Returns null when the entry doesn't exist or isn't public. Throws when Firestore
 * can't be reached, so the page can say "try again" rather than "not available".
 */
export async function fetchLibraryItem(id: string): Promise<LibraryItem | null> {
  try {
    const snap = await getDocOnline(doc(db, "library", id));
    return snap.exists() ? toLibraryItem(snap.id, snap.data()) : null;
  } catch (e) {
    if ((e as { code?: string }).code === "permission-denied") return null; // archived
    throw e;
  }
}

/** Same category first, then entries sharing an audience. Never the item itself. */
export function relatedLibraryItems(item: LibraryItem, all: LibraryItem[], count = 3): LibraryItem[] {
  const score = (o: LibraryItem) =>
    (o.category === item.category ? 2 : 0) + (o.audiences.some((a) => item.audiences.includes(a)) ? 1 : 0);
  return all
    .filter((o) => o.id !== item.id && score(o) > 0)
    .sort((a, b) => score(b) - score(a) || newestFirst(a, b))
    .slice(0, count);
}

export interface ResourceSuggestion {
  id: string;
  title: string;
  url: string | null;
  source: string | null;
  category: LibraryCategoryId | null;
  note: string;
  authorName: string | null;
  status: "pending" | "accepted" | "declined";
  createdAtMs: number | null;
}

export async function fetchSuggestions(): Promise<ResourceSuggestion[]> {
  const snap = await getDocsOnline(collection(db, "resourceSuggestions"));
  return snap.docs
    .map((d) => {
      const x = d.data();
      return {
        id: d.id,
        title: x.title ?? "",
        url: x.url ?? null,
        source: x.source ?? null,
        category: x.category ?? null,
        note: x.note ?? "",
        authorName: x.authorName ?? null,
        status: x.status ?? "pending",
        createdAtMs: x.createdAt?.toMillis?.() ?? null,
      } as ResourceSuggestion;
    })
    .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
}
