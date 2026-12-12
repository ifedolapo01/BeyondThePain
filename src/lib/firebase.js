import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken } from "firebase/app-check";
import { firebaseConfig, useEmulators, EMULATOR_PROJECT_ID, recaptchaEnterpriseSiteKey } from "./firebase-config";

// Settings and the emulator switch live in firebase-config.ts.

// Initialize Firebase only if it hasn't been initialized already
const app = !getApps().length
  ? initializeApp(useEmulators ? { ...firebaseConfig, projectId: EMULATOR_PROJECT_ID } : firebaseConfig)
  : getApp();
// App Check proves requests come from this website (not a script calling Firebase
// directly). It must start before Firestore or Auth are used. Browser only; off with
// the local emulators and until NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY is set.
let appCheck = globalThis.__btpAppCheck ?? null;
if (typeof window !== "undefined" && !useEmulators && recaptchaEnterpriseSiteKey && !appCheck) {
  try {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaEnterpriseSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
    globalThis.__btpAppCheck = appCheck;
  } catch (e) {
    console.error("App Check couldn't start:", e);
  }
}

/** The current App Check token for calls to our own API routes, or null when App Check is off or unavailable. */
async function getAppCheckToken() {
  if (!appCheck) return null;
  try {
    return (await getToken(appCheck, false)).token;
  } catch (e) {
    console.error("Couldn't get an App Check token:", e);
    return null;
  }
}

const db = getFirestore(app);
const auth = getAuth(app);

if (useEmulators && !globalThis.__btpEmulatorsConnected) {
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  globalThis.__btpEmulatorsConnected = true;
}

export { app, db, auth, getAppCheckToken };
