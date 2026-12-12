/**
 * Server-side Firebase App Check. Import only from server code (route handlers,
 * server components, metadata, sitemap).
 *
 * Two jobs:
 *  - give the server's own Firestore REST reads (story pages, sitemap) an App Check
 *    token, so they keep working once App Check is enforced on Firestore;
 *  - verify the App Check token browsers send to /api/upload.
 *
 * Needs FIREBASE_SERVICE_ACCOUNT: the JSON of a Firebase service-account key,
 * stored as a secret environment variable in Vercel (never NEXT_PUBLIC_). Without
 * it, nothing here does anything and the site behaves as it did before App Check.
 *
 * The service account is used ONLY for App Check. Firestore reads still go
 * through the security rules as an anonymous visitor.
 *
 * firebase-admin is loaded only when App Check is configured, so a problem with
 * it (or with the key) can never take down pages on a site that doesn't use it.
 */
import type { App } from "firebase-admin/app";
import type { AppCheck } from "firebase-admin/app-check";
import { firebaseConfig, useEmulators } from "./firebase-config";

const ADMIN_APP_NAME = "btp-app-check";
/** Server tokens live an hour; renew five minutes before they run out. */
const TOKEN_TTL_MS = 60 * 60 * 1000;
const RENEW_MARGIN_MS = 5 * 60 * 1000;

type ServiceAccountJson = { project_id?: string; client_email?: string; private_key?: string };

function readServiceAccount(): ServiceAccountJson | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw) as ServiceAccountJson;
    if (!sa.client_email || !sa.private_key) throw new Error("missing client_email or private_key");
    // Some dashboards store the key with literal "\n" sequences.
    return { ...sa, private_key: sa.private_key.replace(/\\n/g, "\n") };
  } catch (e) {
    console.error("FIREBASE_SERVICE_ACCOUNT is set but isn't a valid service-account JSON:", (e as Error).message);
    return null;
  }
}

/** True when the server can mint and verify App Check tokens (never with the local emulators). */
export function serverAppCheckConfigured(): boolean {
  return !useEmulators && Boolean(process.env.FIREBASE_SERVICE_ACCOUNT);
}

let adminApp: App | null = null;
async function getAdminAppCheck(): Promise<AppCheck> {
  const [{ cert, getApps, initializeApp }, { getAppCheck }] = await Promise.all([
    import("firebase-admin/app"),
    import("firebase-admin/app-check"),
  ]);
  if (adminApp) return getAppCheck(adminApp);
  const existing = getApps().find((a) => a.name === ADMIN_APP_NAME);
  if (existing) return getAppCheck((adminApp = existing));
  const sa = readServiceAccount();
  if (!sa) throw new Error("App Check isn't configured on the server (FIREBASE_SERVICE_ACCOUNT).");
  adminApp = initializeApp(
    {
      credential: cert({ projectId: sa.project_id ?? firebaseConfig.projectId, clientEmail: sa.client_email!, privateKey: sa.private_key! }),
      projectId: firebaseConfig.projectId,
    },
    ADMIN_APP_NAME
  );
  return getAppCheck(adminApp);
}

let cached: { token: string; expiresAt: number } | null = null;
let pending: Promise<string> | null = null;

/**
 * An App Check token for the server's own Firestore reads, or null when App Check
 * isn't configured. Throws if it is configured but a token can't be obtained.
 */
export async function serverAppCheckToken(): Promise<string | null> {
  if (!serverAppCheckConfigured()) return null;
  if (cached && cached.expiresAt - RENEW_MARGIN_MS > Date.now()) return cached.token;
  pending ??= getAdminAppCheck()
    .then((appCheck) => appCheck.createToken(firebaseConfig.appId, { ttlMillis: TOKEN_TTL_MS }))
    .then(({ token, ttlMillis }) => {
      cached = { token, expiresAt: Date.now() + ttlMillis };
      return token;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

/** Whether /api/upload refuses requests without a valid App Check token (otherwise it only logs them). */
export function uploadAppCheckEnforced(): boolean {
  return serverAppCheckConfigured() && process.env.APP_CHECK_ENFORCE_UPLOADS === "true";
}

/**
 * Checks a browser's App Check token. Returns "skipped" when App Check isn't set up
 * on the server, so local development and the pre-App-Check site keep working.
 */
export async function verifyBrowserAppCheckToken(token: string | null): Promise<"valid" | "missing" | "invalid" | "skipped"> {
  if (!serverAppCheckConfigured()) return "skipped";
  if (!token) return "missing";
  try {
    await (await getAdminAppCheck()).verifyToken(token);
    return "valid";
  } catch {
    return "invalid";
  }
}
