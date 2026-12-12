"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, signInAnonymously, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

/**
 * A visitor identity for reactions and bookmarks, without registration.
 *
 * Nothing is created just by reading: an anonymous Firebase account is only made
 * the first time the visitor reacts or saves something (`ensureVisitor`). It lives
 * in this browser; clearing site data or switching devices starts afresh.
 */
export function useVisitor() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [ready, setReady] = useState(false);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u);
        setReady(true);
      }),
    []
  );

  return { uid: user?.uid ?? null, ready };
}

export class VisitorUnavailableError extends Error {
  constructor() {
    super("Reacting and saving aren't available right now. Please try again later.");
  }
}

/** Returns the visitor's uid, signing in anonymously the first time. */
export async function ensureVisitor(): Promise<string> {
  if (auth.currentUser) return auth.currentUser.uid;
  try {
    const cred = await signInAnonymously(auth);
    return cred.user.uid;
  } catch (error) {
    // e.g. auth/operation-not-allowed when Anonymous sign-in isn't enabled in the console.
    console.error("Anonymous sign-in failed:", error);
    throw new VisitorUnavailableError();
  }
}
