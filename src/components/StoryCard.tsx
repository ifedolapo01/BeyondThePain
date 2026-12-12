"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { contributorLabel } from "@/lib/taxonomy";
import { formatDate, type StorySummary } from "@/lib/stories";

type Props = {
  story: StorySummary;
  /** Display name of the story's topic, if it has one. */
  topicName?: string | null;
};

export default function StoryCard({ story, topicName }: Props) {
  const date = formatDate(story.createdAtMs);

  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.4 }}
      className="h-full"
    >
      <Link
        href={`/stories/${story.id}`}
        className="group h-full flex flex-col bg-white border border-gray-100 p-6 rounded-2xl shadow-sm transition-all duration-300 hover:shadow-md hover:border-gray-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
      >
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {story.featured && (
            <span className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
              Community highlight
            </span>
          )}
          <span className="text-xs font-semibold text-accent bg-accent/5 px-2.5 py-1 rounded-full">
            {contributorLabel(story.contributorType)}
          </span>
          {topicName && (
            <span className="text-xs font-medium text-gray-700 bg-gray-100 px-2.5 py-1 rounded-full">{topicName}</span>
          )}
        </div>

        <h2 className="font-bold text-xl mb-2 text-gray-900 group-hover:text-accent transition-colors">{story.title}</h2>

        {story.excerpt && <p className="text-gray-700 line-clamp-3 leading-relaxed flex-grow">{story.excerpt}</p>}

        <div className="mt-5 pt-4 border-t border-gray-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
          <span className="font-medium text-gray-800">
            {story.authorName}
            {story.authorAge ? ` (${story.authorAge})` : ""}
          </span>
          {date && (
            <>
              <span aria-hidden="true">·</span>
              <time dateTime={new Date(story.createdAtMs!).toISOString()}>{date}</time>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{story.readingMinutes} min read</span>
          {story.reactionTotal > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {story.reactionTotal} {story.reactionTotal === 1 ? "reaction" : "reactions"}
              </span>
            </>
          )}
          {(story.hasImages || story.hasVideo) && (
            <span className="ml-auto text-gray-600">
              {story.hasVideo ? "Video" : "Photos"}
              <span className="sr-only"> included</span>
            </span>
          )}
        </div>
        <span className="sr-only">Read the full story</span>
      </Link>
    </motion.article>
  );
}
