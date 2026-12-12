"use client";

import { useId, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { CONTRIBUTOR_TYPES, type ContributorTypeId, type Topic } from "@/lib/taxonomy";

type Props = {
  storyId: string;
  contributorType: ContributorTypeId;
  topic: string | null;
  topics: Topic[];
  onSaved: (values: { contributorType: ContributorTypeId; topic: string | null }) => void;
};

/** Lets an admin set a story's perspective and topic (including older stories that pre-date them). */
export default function StoryClassifier({ storyId, contributorType, topic, topics, onSaved }: Props) {
  const fid = useId();
  const [type, setType] = useState<ContributorTypeId>(contributorType);
  const [topicId, setTopicId] = useState(topic ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const changed = type !== contributorType || (topicId || null) !== topic;

  const save = async () => {
    setState("saving");
    try {
      await updateDoc(doc(db, "stories", storyId), { contributorType: type, topic: topicId || null });
      onSaved({ contributorType: type, topic: topicId || null });
      setState("saved");
    } catch (e) {
      console.error(e);
      setState("error");
    }
  };

  const selectClass = "w-full p-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-accent/20 outline-none";

  return (
    <div className="p-4 rounded-xl bg-gray-50 border border-gray-100">
      <p className="text-sm font-semibold text-gray-900 mb-3">Perspective &amp; topic</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
        <div>
          <label htmlFor={`${fid}-1`} className="text-xs font-semibold text-gray-700">
          Shared by
          </label>
          <select id={`${fid}-1`} className={`${selectClass} mt-1`} value={type} onChange={(e) => { setType(e.target.value as ContributorTypeId); setState("idle"); }}>
            {CONTRIBUTOR_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${fid}-2`} className="text-xs font-semibold text-gray-700">
          Topic
          </label>
          <select id={`${fid}-2`} className={`${selectClass} mt-1`} value={topicId} onChange={(e) => { setTopicId(e.target.value); setState("idle"); }}>
            <option value="">No topic</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.active ? "" : " (off)"}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={save}
          disabled={!changed || state === "saving"}
          className="px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold disabled:opacity-40"
        >
          {state === "saving" ? "Saving…" : "Save"}
        </button>
        <span aria-live="polite" className="text-xs">
          {state === "saved" && <span className="text-green-700">Saved.</span>}
          {state === "error" && <span className="text-red-700">Couldn&apos;t save. Please try again.</span>}
        </span>
      </div>
    </div>
  );
}
