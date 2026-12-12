"use client";

import { useEffect } from "react";
import Link from "next/link";

/** Firestore couldn't be reached while loading the wall. */
export default function EncouragementError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  useEffect(() => {
    console.error("Encouragement wall failed to load:", error);
  }, [error]);

  return (
    <div className="text-center pt-24 min-h-[50vh] px-6" role="alert">
      <h1 className="text-2xl font-bold">We couldn&apos;t load the encouragement wall</h1>
      <p className="text-gray-700 mt-2">This is usually a brief connection problem. Please try again in a moment.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => unstable_retry()}
          className="px-6 py-3 rounded-full bg-accent text-white font-semibold hover:bg-accent-hover"
        >
          Try again
        </button>
        <Link href="/" className="px-6 py-3 rounded-full border border-gray-300 text-gray-800 font-semibold hover:border-gray-500">
          Go to the homepage
        </Link>
      </div>
    </div>
  );
}
