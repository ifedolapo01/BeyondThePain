"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { doc, getDoc, updateDoc, increment } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { motion } from "framer-motion";

import CommentSection from "@/components/CommentSection";
import MedicalDisclaimer from "@/components/MedicalDisclaimer";
import StoryCard from "@/components/StoryCard";
import { contributorLabel, contributorTypeOf, readingMinutes, type ContributorTypeId } from "@/lib/taxonomy";
import { fetchRelatedStories, formatDate, type StorySummary } from "@/lib/stories";

interface Story {
  title: string;
  story: string;
  summary: string | null;
  contributorType: ContributorTypeId;
  topic: string | null;
  topicName: string | null;
  authorName: string;
  authorAge: string | null;
  createdAtMs: number | null;
  empathyCount: number;
  strengthCount: number;
  mediaUrls: string[];
  videoUrl: string | null;
}

type ReactionField = "empathyCount" | "strengthCount";

const REACTIONS: { field: ReactionField; emoji: string; label: string; active: string }[] = [
  { field: "empathyCount", emoji: "❤️", label: "Empathy", active: "bg-red-50 text-red-700 border-red-200" },
  { field: "strengthCount", emoji: "💪", label: "Strength", active: "bg-orange-50 text-orange-700 border-orange-200" },
];

export default function StoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [storyData, setStoryData] = useState<Story | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [reacted, setReacted] = useState<Record<string, boolean>>({});
  const [reactionError, setReactionError] = useState<string | null>(null);
  const [related, setRelated] = useState<StorySummary[]>([]);

  useEffect(() => {
    if (!id) return;
    const fetchStory = async () => {
      try {
        const docSnap = await getDoc(doc(db, "stories", id));
        if (!docSnap.exists()) {
          setNotFound(true);
          return;
        }
        const d = docSnap.data();
        const contributorType = contributorTypeOf(d);
        const topic: string | null = d.topic ?? null;

        let topicName: string | null = null;
        if (topic) {
          try {
            const topicSnap = await getDoc(doc(db, "topics", topic));
            topicName = topicSnap.exists() ? (topicSnap.data().name as string) : null;
          } catch {
            /* topic label is optional */
          }
        }

        setStoryData({
          title: d.title ?? "Untitled",
          story: d.story ?? "",
          summary: d.summary ?? null,
          contributorType,
          topic,
          topicName,
          authorName: d.authorName || "Anonymous",
          authorAge: d.authorAge && d.authorAge !== "Prefer not to say" ? d.authorAge : null,
          createdAtMs: d.createdAt?.toMillis ? d.createdAt.toMillis() : null,
          empathyCount: d.empathyCount || 0,
          strengthCount: d.strengthCount || 0,
          mediaUrls: Array.isArray(d.mediaUrls) ? d.mediaUrls : [],
          videoUrl: d.videoUrl ?? null,
        });

        fetchRelatedStories({ id, topic, contributorType })
          .then(setRelated)
          .catch((e) => console.error("Couldn't load related stories:", e));
      } catch (error) {
        // Pending, rejected or archived stories are not readable by the public.
        console.error("Error fetching story:", error);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };
    fetchStory();
  }, [id]);

  const handleReaction = async (field: ReactionField) => {
    if (reacted[field]) return;
    setReactionError(null);
    setReacted((prev) => ({ ...prev, [field]: true }));
    setStoryData((prev) => (prev ? { ...prev, [field]: prev[field] + 1 } : prev));
    try {
      await updateDoc(doc(db, "stories", id), { [field]: increment(1) });
    } catch (error) {
      console.error("Error reacting:", error);
      setReacted((prev) => ({ ...prev, [field]: false }));
      setStoryData((prev) => (prev ? { ...prev, [field]: prev[field] - 1 } : prev));
      setReactionError("Your reaction couldn't be saved. Please try again.");
    }
  };

  useEffect(() => {
    if (!loading && storyData && window.location.hash === "#comments") {
      setTimeout(() => document.getElementById("comments")?.scrollIntoView({ behavior: "smooth" }), 100);
    }
  }, [loading, storyData]);

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20 min-h-[50vh]" role="status">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-accent" aria-hidden="true"></div>
        <span className="sr-only">Loading story…</span>
      </div>
    );
  }

  if (notFound || !storyData) {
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

  const date = formatDate(storyData.createdAtMs);
  const paragraphs = storyData.story.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  return (
    <div className="px-4">
      <motion.article
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="max-w-3xl mx-auto bg-white px-5 py-8 sm:px-10 md:px-14 md:py-12 rounded-3xl border border-gray-100 shadow-sm mt-4"
      >
        <Link href="/stories" className="inline-block text-sm text-gray-700 hover:text-accent transition-colors mb-8 font-medium">
          &larr; All stories
        </Link>

        <header className="mb-8">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="text-xs font-semibold text-accent bg-accent/5 px-2.5 py-1 rounded-full">
              {contributorLabel(storyData.contributorType)}
            </span>
            {storyData.topic && storyData.topicName && (
              <Link
                href={`/stories?topic=${encodeURIComponent(storyData.topic)}`}
                className="text-xs font-medium text-gray-700 bg-gray-100 px-2.5 py-1 rounded-full hover:bg-gray-200"
              >
                {storyData.topicName}
              </Link>
            )}
          </div>

          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-gray-900 leading-tight mb-4">
            {storyData.title}
          </h1>

          {storyData.summary && <p className="text-lg text-gray-700 leading-relaxed mb-4">{storyData.summary}</p>}

          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-700">
            <span className="font-semibold text-gray-900">
              {storyData.authorName}
              {storyData.authorAge ? ` (${storyData.authorAge})` : ""}
            </span>
            {date && (
              <>
                <span aria-hidden="true">·</span>
                <time dateTime={new Date(storyData.createdAtMs!).toISOString()}>{date}</time>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{readingMinutes(storyData.story)} min read</span>
          </p>
        </header>

        <div className="mb-10">
          <Link
            href={`/stories/${id}/experience`}
            className="inline-flex items-center gap-2 bg-gray-900 text-white px-6 py-3 rounded-full font-medium shadow-md hover:bg-gray-800 transition-all active:scale-[0.98]"
          >
            <span aria-hidden="true">✨</span> Experience this story
          </Link>
        </div>

        {(storyData.mediaUrls.length > 0 || storyData.videoUrl) && (
          <div className="mb-10 space-y-6">
            {storyData.videoUrl && (
              <div className="rounded-2xl overflow-hidden bg-black max-h-[500px]">
                <video src={storyData.videoUrl} controls preload="metadata" className="w-full h-full object-contain">
                  Your browser can&apos;t play this video.
                </video>
              </div>
            )}
            {storyData.mediaUrls.length > 0 && (
              <div className={`grid gap-4 ${storyData.mediaUrls.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                {storyData.mediaUrls.map((url, i) => (
                  <div key={url} className="rounded-2xl overflow-hidden bg-gray-100 aspect-video">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`Photo ${i + 1} shared with “${storyData.title}”`}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="max-w-prose font-serif text-[1.125rem] leading-[1.85] text-gray-800 space-y-6 mb-12">
          {paragraphs.map((p, i) => (
            <p key={i} className="whitespace-pre-line">
              {p}
            </p>
          ))}
        </div>

        <MedicalDisclaimer variant="compact" className="mb-4" />

        <section className="mt-12 pt-8 border-t border-gray-100" aria-labelledby="reactions-heading">
          <h2 id="reactions-heading" className="text-sm font-semibold text-gray-700 mb-4 uppercase tracking-wide">
            Let the author know this reached you
          </h2>
          <div className="flex flex-wrap gap-3">
            {REACTIONS.map((r) => (
              <button
                key={r.field}
                onClick={() => handleReaction(r.field)}
                disabled={reacted[r.field]}
                aria-pressed={Boolean(reacted[r.field])}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-full transition-all font-medium border min-h-11 ${
                  reacted[r.field] ? `${r.active} cursor-default` : "bg-gray-50 text-gray-800 hover:bg-gray-100 border-gray-200"
                }`}
              >
                <span aria-hidden="true">{r.emoji}</span>
                <span>{r.label}</span>
                <span className="ml-1 text-sm px-2 py-0.5 rounded-full bg-white border border-gray-100">
                  {storyData[r.field]}
                  <span className="sr-only"> reactions</span>
                </span>
              </button>
            ))}
          </div>
          <div aria-live="polite">{reactionError && <p className="text-sm text-red-700 mt-3">{reactionError}</p>}</div>
        </section>

        <div id="comments" className="pt-8">
          <CommentSection storyId={id} />
        </div>
      </motion.article>

      {related.length > 0 && (
        <section className="max-w-3xl mx-auto mt-12" aria-labelledby="related-heading">
          <h2 id="related-heading" className="text-2xl font-bold text-gray-900 mb-6">
            More stories you might relate to
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {related.map((s) => (
              <StoryCard key={s.id} story={s} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
