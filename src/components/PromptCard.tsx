"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchPrompts, promptOfTheDay, type Prompt } from "@/lib/engagement";

/** Today's community writing prompt. Renders nothing until an admin has added prompts. */
export default function PromptCard() {
  const [prompt, setPrompt] = useState<Prompt | null>(null);

  useEffect(() => {
    fetchPrompts({ activeOnly: true })
      .then((p) => setPrompt(promptOfTheDay(p)))
      .catch((e) => console.error("Couldn't load prompts:", e));
  }, []);

  if (!prompt) return null;

  return (
    <section aria-labelledby="prompt-heading" className="w-full">
      <div className="rounded-3xl bg-gradient-to-br from-accent/5 to-secondary/5 border border-accent/10 p-8 md:p-12 text-center">
        <h2 id="prompt-heading" className="text-sm font-bold uppercase tracking-[0.2em] text-gray-700 mb-4">
          Today&apos;s writing prompt
        </h2>
        <p className="text-2xl md:text-3xl font-bold text-gray-900 leading-snug max-w-2xl mx-auto mb-6">
          &ldquo;{prompt.text}&rdquo;
        </p>
        <p className="text-gray-700 mb-6">Anyone can answer: a sentence or a whole story, with your name or anonymously.</p>
        <Link
          href={`/submit?prompt=${encodeURIComponent(prompt.id)}`}
          className="inline-flex items-center px-6 py-3 rounded-full bg-accent text-white font-semibold hover:bg-accent-hover shadow-md"
        >
          Write about this
        </Link>
      </div>
    </section>
  );
}
