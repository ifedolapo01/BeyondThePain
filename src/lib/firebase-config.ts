/**
 * Firebase web settings, shared by the browser SDK (src/lib/firebase.js) and
 * server code that reads public data over Firestore's REST API. These values
 * are public by design; Firestore security rules decide what anyone can read.
 */
export const firebaseConfig = {
  apiKey: "AIzaSyAZwF7FFWcG6ciU9zOVQsAJtQzeR4v9bBM",
  authDomain: "beyond-the-pain.firebaseapp.com",
  projectId: "beyond-the-pain",
  storageBucket: "beyond-the-pain.firebasestorage.app",
  messagingSenderId: "1052035165713",
  appId: "1:1052035165713:web:9cdfbe6bbb179a1238cbb0",
  measurementId: "G-BVH72X84ZP",
};

// Local development only: `NEXT_PUBLIC_FIREBASE_EMULATORS=true npm run dev` (with
// `npx firebase emulators:start --project demo-beyond-the-pain`) uses local emulators
// and a demo project, so nothing touches real data. Never set this in production.
export const useEmulators = process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "true";

export const EMULATOR_PROJECT_ID = "demo-beyond-the-pain";
export const activeProjectId = useEmulators ? EMULATOR_PROJECT_ID : firebaseConfig.projectId;

/**
 * reCAPTCHA Enterprise site key for Firebase App Check (public by design). Until it
 * is set in Vercel, App Check stays off and the site works exactly as before.
 */
export const recaptchaEnterpriseSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY ?? "";
