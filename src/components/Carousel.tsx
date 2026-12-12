"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getImageProps } from "next/image";

const images = [
  {
    src: "/images/carousel/consultation.jpg",
    mobileSrc: "/images/carousel/consultation_mobile.png",
    alt: "Medical Consultation",
    caption: "Seeking guidance and care.",
  },
  {
    src: "/images/carousel/awareness.jpg",
    mobileSrc: "/images/carousel/awareness_mobile.png",
    alt: "Sickle Cell Awareness",
    caption: "Visible. Heard. Supported.",
  },
  {
    src: "/images/carousel/pain_2.jpg",
    mobileSrc: "/images/carousel/resilience_mobile.png",
    alt: "Resilience in Difficulty",
    caption: "Finding strength within.",
  },
  {
    src: "/images/carousel/microscopic_resilience.png",
    mobileSrc: "/images/carousel/microscopic_mobile.png",
    alt: "Microscopic Resilience",
    caption: "Strength at the cellular level.",
  },
  {
    src: "/images/carousel/morning_hope.png",
    mobileSrc: "/images/carousel/morning_hope_mobile.png",
    alt: "Morning Hope",
    caption: "Every sunrise brings new strength.",
  },
];

const SLIDE_MS = 6000;

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
/** Reads the visitor's "reduce motion" setting and follows changes to it. Assumes reduced on the server. */
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCE_QUERY).matches,
    () => true,
  );
}

/**
 * Art-directed slide: the browser picks the phone or desktop picture itself,
 * so a phone never downloads the desktop image first.
 */
function Slide({ index }: { index: number }) {
  const image = images[index];
  const common = { alt: image.alt, fill: true, sizes: "100vw" } as const;
  const {
    props: { srcSet: desktop },
  } = getImageProps({ ...common, src: image.src });
  const {
    props: { srcSet: mobile, ...rest },
  } = getImageProps({
    ...common,
    src: image.mobileSrc,
    loading: "eager",
    fetchPriority: index === 0 ? "high" : "auto",
  });

  return (
    <picture>
      <source media="(min-width: 768px)" srcSet={desktop} />
      <source srcSet={mobile} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
      <img {...rest} className="object-cover object-center" />
    </picture>
  );
}

export default function Carousel() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const reduceMotion = usePrefersReducedMotion();

  // Pause while the tab is in the background.
  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Rotate only when nobody asked it to stand still.
  const rotating = !paused && !hidden && !reduceMotion;
  useEffect(() => {
    if (!rotating) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % images.length);
    }, SLIDE_MS);
    return () => clearInterval(timer);
  }, [rotating]);

  const current = images[currentIndex];

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden z-0">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={currentIndex}
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
          className="absolute inset-0 w-full h-full"
        >
          <Slide index={currentIndex} />
          {/* Dark overlays for readability */}
          <div className="absolute inset-0 bg-black/40 z-0" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 z-0" />
        </motion.div>
      </AnimatePresence>

      {/* Subtle caption in the corner */}
      <div className="absolute bottom-8 right-8 z-10 hidden md:block" aria-hidden="true">
        <motion.p
          key={currentIndex}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-sm font-medium text-white/80 bg-black/30 backdrop-blur-md px-4 py-2 rounded-full border border-white/10"
        >
          {current.caption}
        </motion.p>
      </div>

      {/* Slide controls */}
      <div
        role="group"
        aria-label="Background pictures"
        className="absolute bottom-4 md:bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-1 z-10 rounded-full bg-black/25 backdrop-blur-sm px-2"
      >
        {!reduceMotion && (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            aria-label="Pause background pictures"
            className="w-9 h-9 grid place-items-center rounded-full text-white hover:bg-white/15"
          >
            {paused ? (
              <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            ) : (
              <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
              </svg>
            )}
          </button>
        )}
        {images.map((image, index) => (
          <button
            key={image.src}
            type="button"
            onClick={() => setCurrentIndex(index)}
            aria-label={`Show picture ${index + 1} of ${images.length}`}
            aria-current={index === currentIndex ? "true" : undefined}
            className="h-9 min-w-6 px-1 grid place-items-center rounded-full group"
          >
            <span
              aria-hidden="true"
              className={`block h-2 rounded-full transition-all ${
                index === currentIndex ? "w-7 bg-accent" : "w-2 bg-white/60 group-hover:bg-white/90"
              }`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
