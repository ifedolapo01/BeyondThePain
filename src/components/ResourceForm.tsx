"use client";

import { useState } from "react";
import { collection, doc, serverTimestamp } from "firebase/firestore";
import { submitWithTracking } from "@/lib/submissions";
import SubmissionTrackingNote from "@/components/SubmissionTrackingNote";
import { db } from "@/lib/firebase";
import MediaUploader from "@/components/MediaUploader";
import SubmissionConsent from "@/components/SubmissionConsent";
import MedicalDisclaimer from "@/components/MedicalDisclaimer";
import { uploadSubmissionMedia, describeSubmitError } from "@/lib/media";
import { STATUS } from "@/lib/moderation";
import { SITE } from "@/lib/site";
import { MAX_VIDEO_BYTES } from "@/lib/uploadPolicy";
import { motion } from "framer-motion";

type Category = 'Treatment' | 'Hospital' | 'Lifestyle' | 'General';

const EMPTY_FORM = { title: "", category: "General" as Category, content: "", authorName: "" };

export default function ResourceForm() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [consent, setConsent] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [tracked, setTracked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mediaFiles, setMediaFiles] = useState<{images: File[], video: File | null}>({ images: [], video: null });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    if (!form.title.trim() || !form.content.trim()) {
      setError("Please add a title and some details.");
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
      const finalName = form.authorName.trim() === "" ? "Anonymous" : form.authorName.trim();
      const newDocRef = doc(collection(db, "resources"));
      const { mediaUrls, videoUrl } = await uploadSubmissionMedia("resources", newDocRef.id, mediaFiles);

      const tracked = await submitWithTracking("tip", newDocRef, {
        title: form.title.trim(),
        category: form.category,
        // Only positive hospital/provider recommendations are accepted from the public.
        sentiment: form.category === 'Hospital' ? 'Recommended' : null,
        content: form.content.trim(),
        authorName: finalName,
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : null,
        videoUrl,
        status: STATUS.pending,
        consentGiven: true,
        createdAt: serverTimestamp(),
      }, form.title.trim());
      setTracked(tracked);
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      console.error("Error submitting resource:", err);
      setError(describeSubmitError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div role="status" className="max-w-xl mx-auto p-8 rounded-2xl bg-white border border-gray-100 shadow-sm text-center">
        <div className="w-16 h-16 bg-[#008080]/10 rounded-full flex items-center justify-center mx-auto mb-6">
          <span className="text-2xl">✨</span>
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Thank You</h2>
        <p className="text-gray-600 mb-6">
          Your tip has been received and is <strong>waiting for review</strong>. It will appear in
          community tips once a moderator has checked it.
        </p>
        <SubmissionTrackingNote tracked={tracked} />
        <button
          onClick={() => {
            setForm(EMPTY_FORM);
            setMediaFiles({ images: [], video: null });
            setConsent(false);
            setSubmitted(false);
          }}
          className="px-6 py-2.5 rounded-full bg-[#008080] text-white hover:bg-[#006666] transition-colors font-medium shadow-sm"
        >
          Share Something Else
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
          <h2 className="text-sm font-bold text-amber-950">Community Safety Note</h2>
          <p className="text-xs text-amber-800 leading-relaxed">
            Please be mindful and careful of what you share. To keep this a supportive and healing space, do not post any demeaning, insulting, or disrespectful messages.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="authorName" className="block text-sm font-medium text-gray-700 mb-1">
            Name <span className="text-gray-600 font-normal">(Optional)</span>
          </label>
          <input
            id="authorName"
            type="text"
            maxLength={80}
            placeholder="e.g. Jane Doe"
            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] outline-none transition-all"
            value={form.authorName}
            onChange={(e) => setForm({ ...form, authorName: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-1">
            Category
          </label>
          <select
            id="category"
            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] outline-none transition-all appearance-none cursor-pointer"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as Category })}
          >
            <option value="General">General Advice</option>
            <option value="Treatment">Treatment/Medicine</option>
            <option value="Lifestyle">Lifestyle/Tips</option>
            <option value="Hospital">Hospital/Provider</option>
          </select>
        </div>
      </div>

      {form.category === 'Hospital' && (
        <motion.p
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 bg-secondary/5 rounded-xl border border-secondary/10 text-sm text-gray-700 leading-relaxed"
        >
          You can recommend a hospital, clinic or provider that has supported you well. To keep the
          community fair and safe, we don&apos;t publish negative reviews of named providers. If you
          have a concern about care you received, please raise it with the provider or the relevant
          health authority.
        </motion.p>
      )}

      <div>
        <label htmlFor="title" className="block text-sm font-medium text-gray-700 mb-1">
          Post Title
        </label>
        <input
          id="title"
          type="text"
          required
          maxLength={200}
          placeholder="e.g. How I prepare for long hospital stays"
          className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] outline-none transition-all"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
      </div>

      <div>
        <label htmlFor="content" className="block text-sm font-medium text-gray-700 mb-1">
          Details
        </label>
        <textarea
          id="content"
          required
          maxLength={10000}
          placeholder="Share specifically what worked or why to be cautious..."
          className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl h-40 resize-none focus:ring-2 focus:ring-[#008080]/20 focus:border-[#008080] outline-none transition-all"
          value={form.content}
          onChange={(e) => setForm({ ...form, content: e.target.value })}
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

      <MedicalDisclaimer />

      <SubmissionConsent
        publicItems={["your title", "your details", "the category", "the name you enter", ...(SITE.mediaUploadsEnabled ? ["any photos or video"] : [])]}
        checked={consent}
        mentionsMedia={SITE.mediaUploadsEnabled}
        onChange={setConsent}
        accent="secondary"
      />

      <div aria-live="assertive">
        {error && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">{error}</p>
        )}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-3.5 rounded-xl bg-[#008080] text-white hover:bg-[#006666] transition-colors font-medium text-lg shadow-sm hover:shadow active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
      >
        {isSubmitting ? "Sending..." : "Send for review"}
      </button>
    </form>
  );
}
