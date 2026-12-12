"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { doc } from "firebase/firestore";
import { getDocOnline } from "@/lib/firestore-read";

import StoryArticle from "@/components/StoryArticle";
import { auth, db } from "@/lib/firebase";
import { toStoryView, type StoryView } from "@/lib/story-view";

type Preview = { story: StoryView; status: string };

/**
 * Shown when a story doesn't exist or isn't public (pending, rejected, archived).
 * A signed-in admin following a link from the moderation desk still gets a
 * read-only preview; Firestore rules decide, so nobody else can load it.
 */
export default function StoryNotFound() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    if (!id) return;
    return onAuthStateChanged(auth, async (user) => {
      if (!user || user.isAnonymous) return setPreview(null);
      try {
        const admin = await getDocOnline(doc(db, "admins", user.uid));
        if (!admin.exists()) return;
        const snap = await getDocOnline(doc(db, "stories", id));
        if (!snap.exists()) return;
        const d = snap.data();
        setPreview({ story: toStoryView(id, d), status: typeof d.status === "string" ? d.status : "published" });
      } catch {
        /* not an admin, or the story is gone: keep the plain message */
      }
    });
  }, [id]);

  if (preview) {
    return (
      <StoryArticle
        story={preview.story}
        preview
        notice={
          <div role="note" className="mb-8 p-4 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-950">
            <p className="font-semibold">Admin preview: this story is {preview.status}, so the public can&apos;t see it.</p>
            <p className="mt-1">
              Reactions, comments and saving are switched off here. Manage it from the{" "}
              <Link href="/admin" className="underline font-medium">
                moderation desk
              </Link>
              .
            </p>
          </div>
        }
      />
    );
  }

  return (
    <div className="text-center pt-24 min-h-[50vh] px-6">
      <h1 className="text-2xl font-bold">Story not available</h1>
      <p className="text-gray-700 mt-2">This story doesn&apos;t exist, has been removed, or is still waiting for review.</p>
      <Link href="/stories" className="text-accent underline mt-4 inline-block">
        Browse all stories
      </Link>
    </div>
  );
}
