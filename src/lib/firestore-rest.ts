/**
 * Server-side reads of PUBLIC Firestore data over the REST API.
 *
 * Requests carry no sign-in, so Firestore security rules treat them exactly like
 * an anonymous visitor: anything that isn't public (pending, rejected or archived
 * stories, private records) is refused. Server code can never show more than the
 * rules allow, and needs no service account.
 *
 * Import this only from server code (pages, metadata, sitemap).
 */
import { activeProjectId, firebaseConfig, useEmulators } from "./firebase-config";
import { decodeFields, isSafeDocId, type RestValue } from "./firestore-decode";
import { serverAppCheckToken } from "./app-check-server";

const ROOT = useEmulators
  ? `http://127.0.0.1:8080/v1/projects/${activeProjectId}/databases/(default)/documents`
  : `https://firestore.googleapis.com/v1/projects/${activeProjectId}/databases/(default)/documents`;

const TIMEOUT_MS = 8000;

/** Firestore couldn't be reached or answered with an unexpected error. Not the same as "not public". */
export class FirestoreUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FirestoreUnavailableError";
  }
}

function withKey(url: string): string {
  return useEmulators ? url : `${url}${url.includes("?") ? "&" : "?"}key=${firebaseConfig.apiKey}`;
}

let appCheckRetryAfter = 0;
async function appCheckTokenOrNull(): Promise<string | null> {
  if (Date.now() < appCheckRetryAfter) return null;
  try {
    return await serverAppCheckToken();
  } catch (e) {
    appCheckRetryAfter = Date.now() + 5 * 60 * 1000; // don't retry on every request
    console.error("App Check token unavailable; reading Firestore without one:", (e as Error).message);
    return null;
  }
}

async function request(url: string, init: RequestInit & { next?: { revalidate?: number } }): Promise<Response> {
  // Once App Check is enforced on Firestore, every request needs a token. If App Check
  // is set up but a token can't be had (e.g. a bad FIREBASE_SERVICE_ACCOUNT), read
  // without one: that still works until enforcement is switched on, so a setup
  // mistake shows in the logs instead of taking pages down.
  const appCheck = await appCheckTokenOrNull();
  const headers = new Headers(init.headers);
  if (appCheck) headers.set("X-Firebase-AppCheck", appCheck);
  try {
    return await fetch(withKey(url), { ...init, headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    throw new FirestoreUnavailableError(`Firestore request failed: ${(e as Error).message}`);
  }
}

/**
 * Reads one document as an anonymous visitor would. Returns null when it doesn't
 * exist or isn't public; throws FirestoreUnavailableError when Firestore can't answer.
 * Not cached by default, so a moderation decision takes effect on the next page view.
 * Pass `revalidateSeconds` where slightly stale data is fine (collection previews),
 * to save reads on the free plan.
 */
export async function getPublicDocument(
  collection: string,
  id: string,
  opts: { revalidateSeconds?: number } = {},
): Promise<Record<string, unknown> | null> {
  if (!isSafeDocId(id)) return null;
  const res = await request(
    `${ROOT}/${collection}/${id}`,
    opts.revalidateSeconds ? { next: { revalidate: opts.revalidateSeconds } } : { cache: "no-store" },
  );
  if (res.status === 404) return null;
  if (res.status === 403) {
    // Normally the rules saying "not public". Anything else (e.g. App Check refusing
    // the request) is logged so a misconfiguration doesn't hide as "story not found".
    const message = await res.text().catch(() => "");
    if (!/insufficient permissions/i.test(message)) console.error(`Firestore refused ${collection}/${id}:`, message.slice(0, 300));
    return null;
  }
  if (!res.ok) throw new FirestoreUnavailableError(`Firestore answered ${res.status}`);
  const json = (await res.json()) as { fields?: Record<string, RestValue> };
  return decodeFields(json.fields ?? {});
}

/** Published story IDs (and when they were shared), for the sitemap. Cached for an hour. */
export async function listPublishedStoryIds(max = 1000): Promise<{ id: string; createdAt: Date | null }[]> {
  const res = await request(`${ROOT}:runQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "stories" }],
        where: { fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: { stringValue: "published" } } },
        select: { fields: [{ fieldPath: "createdAt" }] },
        limit: max,
      },
    }),
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new FirestoreUnavailableError(`Firestore answered ${res.status}`);
  const rows = (await res.json()) as { document?: { name: string; fields?: Record<string, RestValue> } }[];
  return rows
    .filter((r) => r.document)
    .map((r) => {
      const fields = decodeFields(r.document!.fields ?? {});
      return { id: r.document!.name.split("/").pop()!, createdAt: fields.createdAt instanceof Date ? fields.createdAt : null };
    });
}

/**
 * Published notes for the encouragement wall, newest first. Never cached, so an
 * approval or removal shows on the next view. Sorted here rather than in the
 * query, so no composite index is needed; fine while the wall is a few hundred notes.
 */
export async function listPublishedEncouragement(max = 500): Promise<{ id: string; fields: Record<string, unknown> }[]> {
  const res = await request(`${ROOT}:runQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "encouragement" }],
        where: { fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: { stringValue: "published" } } },
        select: { fields: ["message", "authorName", "contributorType", "createdAt"].map((fieldPath) => ({ fieldPath })) },
        limit: max,
      },
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new FirestoreUnavailableError(`Firestore answered ${res.status}`);
  const rows = (await res.json()) as { document?: { name: string; fields?: Record<string, RestValue> } }[];
  return rows
    .filter((r) => r.document)
    .map((r) => ({ id: r.document!.name.split("/").pop()!, fields: decodeFields(r.document!.fields ?? {}) }));
}

/**
 * Published story collections. Cached for a minute: collections change rarely,
 * and the list is read on every story page.
 */
export async function listPublishedCollections(max = 100): Promise<{ id: string; fields: Record<string, unknown> }[]> {
  const res = await request(`${ROOT}:runQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "storyCollections" }],
        where: { fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: { stringValue: "published" } } },
        select: { fields: ["title", "description", "storyIds", "order", "updatedAt"].map((fieldPath) => ({ fieldPath })) },
        limit: max,
      },
    }),
    next: { revalidate: 60 },
  });
  if (!res.ok) throw new FirestoreUnavailableError(`Firestore answered ${res.status}`);
  const rows = (await res.json()) as { document?: { name: string; fields?: Record<string, RestValue> } }[];
  return rows
    .filter((r) => r.document)
    .map((r) => ({ id: r.document!.name.split("/").pop()!, fields: decodeFields(r.document!.fields ?? {}) }));
}

/**
 * Published awareness initiatives. Cached for a minute to save reads; the
 * detail page reads its initiative fresh.
 */
export async function listPublishedInitiatives(max = 300): Promise<{ id: string; fields: Record<string, unknown> }[]> {
  const res = await request(`${ROOT}:runQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "initiatives" }],
        where: { fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: { stringValue: "published" } } },
        select: {
          fields: ["kind", "title", "summary", "startDate", "endDate", "timeNote", "location", "organiser", "link", "status", "featured"].map(
            (fieldPath) => ({ fieldPath }),
          ),
        },
        limit: max,
      },
    }),
    next: { revalidate: 60 },
  });
  if (!res.ok) throw new FirestoreUnavailableError(`Firestore answered ${res.status}`);
  const rows = (await res.json()) as { document?: { name: string; fields?: Record<string, RestValue> } }[];
  return rows
    .filter((r) => r.document)
    .map((r) => ({ id: r.document!.name.split("/").pop()!, fields: decodeFields(r.document!.fields ?? {}) }));
}
