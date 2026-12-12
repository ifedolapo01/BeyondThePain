"use client";

import { MotionConfig } from "framer-motion";

/** Respects the visitor's "reduce motion" setting for every Framer Motion animation on the site. */
export default function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
