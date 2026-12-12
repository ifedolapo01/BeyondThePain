"use client";

import Link from "next/link";
import FeaturedStories from "@/components/FeaturedStories";
import ImpactDashboard from "@/components/ImpactDashboard";
import Carousel from "@/components/Carousel";
import TopicGrid from "@/components/TopicGrid";
import { motion } from "framer-motion";
import { CONTRIBUTOR_TYPES } from "@/lib/taxonomy";

export default function Home() {
  const container = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.2 } },
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { duration: 0.6 } },
  };

  return (
    <div className="flex flex-col gap-16 pb-12">
      {/* Hero */}
      <section className="relative w-full min-h-[90dvh] flex items-center justify-center overflow-hidden -mt-28">
        <Carousel />

        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="relative z-10 text-center max-w-4xl mx-auto px-6 pt-48 pb-12 md:pt-40 md:pb-20"
        >
          <motion.h1
            variants={item}
            className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-white mb-6 leading-tight drop-shadow-lg"
          >
            Real stories. Real pain. <br />
            <span className="text-accent lg:text-5xl text-glow">Real strength.</span>
          </motion.h1>

          <motion.p
            variants={item}
            className="text-base sm:text-lg md:text-xl text-white mb-10 leading-relaxed max-w-2xl mx-auto drop-shadow-md"
          >
            A community for sickle cell warriors and everyone who loves, raises, teaches, treats or stands beside
            them. Share your experience, read others&apos;, and feel understood.
          </motion.p>

          <motion.div variants={item} className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Link
              href="/stories"
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-accent text-white hover:bg-accent-hover transition-all font-semibold shadow-lg hover:shadow-xl hover:-translate-y-1 active:scale-95"
            >
              Explore Stories
            </Link>
            <Link
              href="/submit"
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-white text-gray-900 border-2 border-white hover:bg-gray-50 transition-all font-semibold shadow-sm hover:-translate-y-1 active:scale-95"
            >
              Share Your Story
            </Link>
          </motion.div>
        </motion.div>
      </section>

      <div className="max-w-5xl mx-auto w-full px-6 flex flex-col gap-24">
        {/* Who belongs here */}
        <section aria-labelledby="belong-heading" className="text-center">
          <h2 id="belong-heading" className="text-3xl font-bold tracking-tight text-gray-900 mb-4">
            Everyone touched by sickle cell belongs here
          </h2>
          <p className="text-lg text-gray-700 max-w-2xl mx-auto leading-relaxed mb-8">
            You don&apos;t need to live with sickle cell to share. Every experience helps someone feel less alone
            and helps others understand, whether you&apos;re living with it, raising a child with it, or sitting
            next to someone in class who has it.
          </p>
          <ul className="flex flex-wrap justify-center gap-2 mb-8" aria-label="Read stories shared by">
            {CONTRIBUTOR_TYPES.filter((t) => t.id !== "other").map((t) => (
              <li key={t.id}>
                <Link
                  href={`/stories?type=${t.id}`}
                  className="inline-block px-4 py-2 rounded-full bg-white border border-gray-200 text-sm font-medium text-gray-800 hover:border-accent hover:text-accent transition-colors"
                >
                  {t.plural}
                </Link>
              </li>
            ))}
          </ul>
          <Link
            href="/submit"
            className="inline-flex items-center px-6 py-3 rounded-full bg-accent/5 text-accent border border-accent/20 font-semibold hover:bg-accent hover:text-white transition-colors"
          >
            Share your perspective
          </Link>
        </section>

        {/* Impact */}
        <section className="max-w-3xl mx-auto w-full">
          <h2 className="text-center text-sm font-bold uppercase tracking-[0.2em] text-gray-600 mb-8">Our Collective Impact</h2>
          <ImpactDashboard />
        </section>

        {/* Story of the week */}
        <section className="w-full" aria-labelledby="featured-heading">
          <div className="flex items-center justify-between mb-8">
            <h2 id="featured-heading" className="text-3xl font-bold tracking-tight text-accent">
              Story of the Week
            </h2>
            <Link href="/stories" className="text-sm font-semibold text-accent hover:text-accent-hover">
              View all &rarr;
            </Link>
          </div>
          <FeaturedStories />
        </section>

        <TopicGrid />

        {/* Why I built this */}
        <section className="max-w-4xl mx-auto w-full">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="border-y border-gray-200 py-16 flex flex-col md:flex-row gap-12 items-center"
          >
            <div className="flex-shrink-0 md:w-1/3 flex flex-col items-center md:items-start text-center md:text-left">
              <div className="w-20 h-20 rounded-full bg-accent text-white flex items-center justify-center font-bold text-3xl shadow-lg mb-6" aria-hidden="true">
                I
              </div>
              <h2 className="text-3xl font-bold text-gray-900 mb-2">Why I Built This</h2>
            </div>
            <div className="md:w-2/3 text-gray-700 leading-relaxed font-medium text-xl space-y-6">
              <p>For a long time, many of my experiences living with Sickle cell disease felt difficult to explain to others.</p>
              <p>
                This platform was created to bridge that gap to give people a way to share, listen and understand what
                life really feels like beyond the surface.
              </p>
              <p>Because sometimes, the most powerful way to create awareness is simply to listen.</p>
              <Link href="/about" className="inline-block text-base font-semibold text-accent hover:underline">
                More about Beyond the Pain &rarr;
              </Link>
            </div>
          </motion.div>
        </section>
      </div>
    </div>
  );
}
