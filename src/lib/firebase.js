import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { firebaseConfig, useEmulators, EMULATOR_PROJECT_ID } from "./firebase-config";

// Settings and the emulator switch live in firebase-config.ts.

// Initialize Firebase only if it hasn't been initialized already
const app = !getApps().length
  ? initializeApp(useEmulators ? { ...firebaseConfig, projectId: EMULATOR_PROJECT_ID } : firebaseConfig)
  : getApp();
const db = getFirestore(app);
const auth = getAuth(app);

if (useEmulators && !globalThis.__btpEmulatorsConnected) {
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  globalThis.__btpEmulatorsConnected = true;
}

export { app, db, auth };
