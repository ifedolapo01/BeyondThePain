import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getAuth, connectAuthEmulator } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyAZwF7FFWcG6ciU9zOVQsAJtQzeR4v9bBM",
  authDomain: "beyond-the-pain.firebaseapp.com",
  projectId: "beyond-the-pain",
  storageBucket: "beyond-the-pain.firebasestorage.app",
  messagingSenderId: "1052035165713",
  appId: "1:1052035165713:web:9cdfbe6bbb179a1238cbb0",
  measurementId: "G-BVH72X84ZP"
};

// Local development only: `NEXT_PUBLIC_FIREBASE_EMULATORS=true npm run dev` (with
// `npx firebase emulators:start --project demo-beyond-the-pain`) uses local emulators
// and a demo project, so nothing touches real data. Never set this in production.
const useEmulators = process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "true";

// Initialize Firebase only if it hasn't been initialized already
const app = !getApps().length
  ? initializeApp(useEmulators ? { ...firebaseConfig, projectId: "demo-beyond-the-pain" } : firebaseConfig)
  : getApp();
const db = getFirestore(app);
const auth = getAuth(app);

if (useEmulators && !globalThis.__btpEmulatorsConnected) {
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  globalThis.__btpEmulatorsConnected = true;
}

export { app, db, auth };
