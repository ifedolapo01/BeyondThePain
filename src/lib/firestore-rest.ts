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

async function request(url: string, init: RequestInit & { next?: { revalidate?: number } }): Promise<Response> {
  // Once App Check is enforced on Firestore, every request needs a token. If App Check
  // is set up but a token can't be had, say "unavailable", never "not public".
  let appCheck: string | null;
  try {
    appCheck = await serverAppCheckToken();
  } catch (e) {
    throw new FirestoreUnavailableError(`App Check token unavailable: ${(e as Error).message}`);
  }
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
 * Never cached, so a moderation decision takes effect on the next page view.
 */
export async function getPublicDocument(collection: string, id: string): Promise<Record<string, unknown> | null> {
  if (!isSafeDocId(id)) return null;
  const res = await request(`${ROOT}/${collection}/${id}`, { cache: "no-store" });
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
