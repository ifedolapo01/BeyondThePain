"use client";
import { useState } from "react";
import { collection, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import MediaUploader from "@/components/MediaUploader";
import SubmissionConsent from "@/components/SubmissionConsent";
import { uploadSubmissionMedia, describeSubmitError } from "@/lib/media";
import { STATUS } from "@/lib/moderation";
import { SITE } from "@/lib/site";
import { MAX_VIDEO_BYTES } from "@/lib/uploadPolicy";

const EMPTY_FORM = { title: "", category: "patient", story: "", authorName: "", authorAge: "" };

export default function StoryForm() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [consent, setConsent] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mediaFiles, setMediaFiles] = useState<{images: File[], video: File | null}>({ images: [], video: null });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return; // guard against double submission
    setError(null);

    if (!form.title.trim() || !form.story.trim()) {
      setError("Please add a title and your story.");
      return;
    }
    if (!consent) {
      setError("Please confirm the agreement at the bottom of the form.");
      return;
    }
    if (!navigator.onLine) {
      setError("You appear to be offline. Your writing is still here: reconnect and try again.");
      return;
    }

    setIsSubmitting(true);
    try {
      const categoryMap: Record<string, "Patient" | "Caregiver" | "Observer"> = {
        patient: "Patient",
        caregiver: "Caregiver",
        observer: "Observer",
      };
      const mappedCategory = categoryMap[form.category] || "Patient";
      const story = form.story.trim();
      const snippet = story.length > 150 ? story.substring(0, 150) + "..." : story;
      const finalName = form.authorName.trim() === "" ? "Anonymous" : form.authorName.trim();

      const newDocRef = doc(collection(db, "stories"));
      const { mediaUrls, videoUrl } = await uploadSubmissionMedia("stories", newDocRef.id, mediaFiles);

      await setDoc(newDocRef, {
        title: form.title.trim(),
        category: mappedCategory,
        snippet,
        story,
        authorName: finalName,
        authorAge: form.authorAge || "Prefer not to say",
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : null,
        videoUrl,
        status: STATUS.pending,
        consentGiven: true,
        createdAt: serverTimestamp(),
      });
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Error submitting story:", err);
      setError(describeSubmitError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div role="status" className="max-w-xl mx-auto p-8 rounded-2xl bg-white border border-gray-100 shadow-sm text-center">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Thank you for sharing</h2>
        <p className="text-gray-600 mb-3">
          Your story has been received and is <strong>waiting for review</strong>. It will appear on the
          site once a moderator has read and approved it.
        </p>
        <p className="text-gray-600 mb-6">Your voice matters here.</p>
        <button
          onClick={() => {
            setForm(EMPTY_FORM);
            setMediaFiles({ images: [], video: null });
            setConsent(false);
            setSubmitted(false);
          }}
          className="px-6 py-2.5 rounded-full bg-accent text-white hover:bg-accent-hover transition-colors font-medium shadow-sm"
        >
          Share Another Story
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6 max-w-xl mx-auto bg-white p-8 rounded-2xl border border-gray-100 shadow-sm">
      {/* Community Safety Note */}
      <div className="p-4 bg-amber-50/50 border border-amber-200/60 rounded-xl flex items-start gap-3 text-left">
        <span className="text-amber-600 text-lg leading-none mt-0.5">⚠️</span>
        <div className="space-y-1">
          <h4 className="text-sm font-bold text-amber-950">Community Safety Note</h4>
          <p className="text-xs text-amber-800 leading-relaxed">
            Please be mindful and careful of what you share. To keep this a supportive and healing space, do not post any demeaning, insulting, or disrespectful messages.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="authorName" className="block text-sm font-medium text-gray-700 mb-1">
            Name <span className="text-gray-400 font-normal">(Optional)</span>
          </label>
          <input
            id="authorName"
            type="text"
            maxLength={80}
            placeholder="e.g. Jane Doe or 'Anonymous'"
            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all"
            value={form.authorName}
            onChange={(e) => setForm({ ...form, authorName: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="authorAge" className="block text-sm font-medium text-gray-700 mb-1">
            Age Range <span className="text-gray-400 font-normal">(Optional)</span>
          </label>
          <select
            id="authorAge"
            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all appearance-none cursor-pointer"
            value={form.authorAge}
            onChange={(e) => setForm({ ...form, authorAge: e.target.value })}
          >
            <option value="">Select Age Range</option>
            <option value="Under 18">Under 18</option>
            <option value="18-24">18-24</option>
            <option value="25-34">25-34</option>
            <option value="35-44">35-44</option>
            <option value="45-54">45-54</option>
            <option value="55+">55+</option>
            <option value="Prefer not to say">Prefer not to say</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="title" className="block text-sm font-medium text-gray-700 mb-1">
          Title
        </label>
        <input
          id="title"
          type="text"
          required
          maxLength={200}
          placeholder="Give your story a meaningful title"
          className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
      </div>

      <div>
        <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-1">
          Perspective
        </label>
        <select
          id="category"
          className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all appearance-none cursor-pointer"
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
        >
          <option value="patient">I live with it</option>
          <option value="caregiver">I care for someone</option>
          <option value="observer">I&apos;ve experienced it indirectly</option>
        </select>
      </div>

      <div>
        <label htmlFor="story" className="block text-sm font-medium text-gray-700 mb-1">
          Your Story
        </label>
        <textarea
          id="story"
          required
          maxLength={50000}
          placeholder="Share what it really feels like..."
          className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl h-48 resize-none focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all"
          value={form.story}
          onChange={(e) => setForm({ ...form, story: e.target.value })}
        />
      </div>

      {SITE.mediaUploadsEnabled && (
        <MediaUploader
          onFilesChange={(files) => setMediaFiles(files)}
          maxImages={4}
          maxVideo={1}
          maxImageSizeMB={20} // originals; they're resized and re-encoded before upload
          maxVideoSizeMB={MAX_VIDEO_BYTES / 1024 / 1024}
        />
      )}

      <SubmissionConsent
        publicItems={["your title", "your story", "your perspective", "the name you enter", "your age range", ...(SITE.mediaUploadsEnabled ? ["any photos or video"] : [])]}
        checked={consent}
        mentionsMedia={SITE.mediaUploadsEnabled}
        onChange={setConsent}
      />

      <div aria-live="assertive">
        {error && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">{error}</p>
        )}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-3.5 rounded-xl bg-accent text-white hover:bg-accent-hover transition-colors font-medium text-lg shadow-sm hover:shadow active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
      >
        {isSubmitting ? "Sending..." : "Send for review"}
      </button>
    </form>
  );
}
