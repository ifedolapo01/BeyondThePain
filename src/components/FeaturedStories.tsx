"use client";

import { useState, useEffect } from "react";
import StoryCard from "@/components/StoryCard";
import { collection, getDocs, query, orderBy, limit, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { STATUS } from "@/lib/moderation";
import { toStorySummary, type StorySummary } from "@/lib/stories";

/**
 * Story of the Week: currently the most-appreciated of the 20 newest stories.
 * (Admin-chosen featured stories replace this in Phase 2.)
 */
export default function FeaturedStories() {
  const [story, setStory] = useState<StorySummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStories = async () => {
      try {
        const q = query(collection(db, "stories"), where("status", "==", STATUS.published), orderBy("createdAt", "desc"), limit(20));
        const snap = await getDocs(q);
        const recent = snap.docs.map(toStorySummary);
        recent.sort((a, b) => b.reactionTotal - a.reactionTotal);
        setStory(recent[0] ?? null);
      } catch (error) {
        console.error("Error fetching featured stories:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchStories();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center py-10" role="status">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent" aria-hidden="true"></div>
        <span className="sr-only">Loading…</span>
      </div>
    );
  }

  if (!story) {
    return <div className="text-center py-10 text-gray-700">No stories shared yet. Be the first!</div>;
  }

  return <StoryCard story={story} />;
}
