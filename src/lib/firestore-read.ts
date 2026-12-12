/**
 * Firestore reads that never mistake "offline" for "empty".
 *
 * The SDK's getDocs/getDoc quietly fall back to the local cache when the server
 * can't be reached. The site keeps no offline cache, so that fallback returns an
 * empty result and pages would say "nothing here yet" instead of "couldn't load".
 * These wrappers keep normal reads (so the visitor's own just-made changes still
 * show) but throw an "unavailable" error when the answer came only from the cache.
 */
import {
  getDoc,
  getDocs,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
} from "firebase/firestore";

export class FirestoreOfflineError extends Error {
  readonly code = "unavailable";
  constructor() {
    super("Firestore couldn't be reached.");
    this.name = "FirestoreOfflineError";
  }
}

export async function getDocsOnline<T = DocumentData>(q: Query<T>): Promise<QuerySnapshot<T>> {
  const snap = await getDocs(q);
  if (snap.metadata.fromCache) throw new FirestoreOfflineError();
  return snap;
}

export async function getDocOnline<T = DocumentData>(ref: DocumentReference<T>): Promise<DocumentSnapshot<T>> {
  const snap = await getDoc(ref);
  if (snap.metadata.fromCache) throw new FirestoreOfflineError();
  return snap;
}
