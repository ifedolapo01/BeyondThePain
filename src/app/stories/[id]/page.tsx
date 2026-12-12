"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { motion } from "framer-motion";

import CommentSection from "@/components/CommentSection";
import MedicalDisclaimer from "@/components/MedicalDisclaimer";
import StoryCard from "@/components/StoryCard";
import { contributorLabel, contributorTypeOf, readingMinutes, type ContributorTypeId } from "@/lib/taxonomy";
import { fetchRelatedStories, formatDate, type StorySummary } from "@/lib/stories";
import ReactionBar from "@/components/ReactionBar";
import ReportButton from "@/components/ReportButton";
import BookmarkButton from "@/components/BookmarkButton";
import { legacyReactionTotal, readReactionCounts, type ReactionCounts } from "@/lib/engagement";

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
  reactionCounts: ReactionCounts;
  legacyReactions: number;
  promptText: string | null;
  featured: boolean;
  mediaUrls: string[];
  videoUrl: string | null;
}

export default function StoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [storyData, setStoryData] = useState<Story | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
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

        let promptText: string | null = null;
        if (d.promptId) {
          try {
            const promptSnap = await getDoc(doc(db, "prompts", d.promptId));
            promptText = promptSnap.exists() ? (promptSnap.data().text as string) : null;
          } catch {
            /* optional */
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
          reactionCounts: readReactionCounts(d),
          legacyReactions: legacyReactionTotal(d),
          promptText,
          featured: d.featured === true,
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
            {storyData.featured && (
              <span className="text-xs font-semibold text-amber-900 bg-amber-100 px-2.5 py-1 rounded-full">Featured</span>
            )}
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

          {storyData.promptText && (
            <p className="text-sm text-gray-700 mb-3">
              Written in response to: <em>&ldquo;{storyData.promptText}&rdquo;</em>
            </p>
          )}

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

        <div className="mb-10 flex flex-wrap items-center gap-3">
          <BookmarkButton kind="story" targetId={id} title={storyData.title} />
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
        <div className="mb-4">
          <ReportButton targetPath={`stories/${id}`} what="story" />
        </div>

        <ReactionBar storyId={id} initialCounts={storyData.reactionCounts} legacyTotal={storyData.legacyReactions} />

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
