"use client";

import { useEffect, useState } from "react";
import { collection, getAggregateFromServer, getCountFromServer, query, sum, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { motion } from "framer-motion";
import { STATUS } from "@/lib/moderation";

export default function ImpactDashboard() {
  const [stats, setStats] = useState({
    totalStories: 0,
    totalInsights: 0,
    totalSupport: 0
  });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const fetchGlobalStats = async () => {
      try {
        // Server-side aggregation: costs a handful of reads instead of downloading every document.
        const publishedStories = query(collection(db, "stories"), where("status", "==", STATUS.published));
        const publishedResources = query(collection(db, "resources"), where("status", "==", STATUS.published));

        // Each aggregation runs on its own: when count() and sum()s share one query, Firestore only
        // counts documents that contain every summed field, which would leave out newer stories.
        const sumOf = async (field: string) =>
          (await getAggregateFromServer(publishedStories, { total: sum(field) })).data().total || 0;
        const [storyCount, empathy, strength, reactions, resourceCount] = await Promise.all([
          getCountFromServer(publishedStories).then((r) => r.data().count),
          sumOf("empathyCount"),
          sumOf("strengthCount"),
          sumOf("reactionTotal"),
          getCountFromServer(publishedResources),
        ]);

        const supportCount = empathy + strength + reactions;
        const resourceTotal = resourceCount.data().count;

        setStats({
          totalStories: storyCount,
          totalInsights: resourceTotal,
          totalSupport: supportCount
        });
      } catch (error) {
        console.error("Error fetching global stats:", error);
        setFailed(true);
      } finally {
        setLoading(false);
      }
    };

    fetchGlobalStats();
  }, []);

  // Never show misleading zeros when the numbers couldn't be loaded.
  if (loading || failed) return null;

  const container = {
    hidden: { opacity: 0, scale: 0.95 },
    show: {
      opacity: 1,
      scale: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 10 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <motion.div 
      variants={container}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true }}
      className="bg-accent/5 rounded-3xl p-8 md:p-12 border border-accent/10"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-center items-start">
        <motion.div variants={item} className="flex flex-col items-center">
          <span className="text-4xl md:text-5xl font-black text-accent mb-2">{stats.totalStories}</span>
          <span className="text-sm font-semibold uppercase tracking-wider text-gray-500">
            {stats.totalStories === 1 ? 'Story Shared' : 'Stories Shared'}
          </span>
          <p className="text-xs text-gray-600 mt-2 max-w-[150px]">Each journey shared lighting the path for others.</p>
        </motion.div>

        <motion.div variants={item} className="flex flex-col items-center">
          <span className="text-4xl md:text-5xl font-black text-[#008080] mb-2">{stats.totalInsights}</span>
          <span className="text-sm font-semibold uppercase tracking-wider text-gray-500">
            {stats.totalInsights === 1 ? 'Insight' : 'Insights'}
          </span>
          <p className="text-xs text-gray-600 mt-2 max-w-[150px]">Practical advice and community resources.</p>
        </motion.div>
        
        <motion.div variants={item} className="flex flex-col items-center">
          <span className="text-4xl md:text-5xl font-black text-accent mb-2">{stats.totalSupport}</span>
          <span className="text-sm font-semibold uppercase tracking-wider text-gray-500">
            {stats.totalSupport === 1 ? 'Act of Support' : 'Acts of Support'}
          </span>
          <p className="text-xs text-gray-600 mt-2 max-w-[150px]">Hearts touched and strength shared together.</p>
        </motion.div>
      </div>
    </motion.div>
  );
}
