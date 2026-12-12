"use client";
import { useEffect, useRef, useState } from "react";
import { collection, doc, serverTimestamp } from "firebase/firestore";
import { submitWithTracking } from "@/lib/submissions";
import SubmissionTrackingNote from "@/components/SubmissionTrackingNote";
import { db } from "@/lib/firebase";
import MediaUploader from "@/components/MediaUploader";
import SubmissionConsent from "@/components/SubmissionConsent";
import { uploadSubmissionMedia, describeSubmitError } from "@/lib/media";
import { STATUS } from "@/lib/moderation";
import { SITE } from "@/lib/site";
import { MAX_VIDEO_BYTES } from "@/lib/uploadPolicy";
import { fetchTopics } from "@/lib/stories";
import { CONTRIBUTOR_TYPES, GUIDED_PROMPTS, countWords, type Topic } from "@/lib/taxonomy";
import { fetchPrompts, type Prompt } from "@/lib/engagement";
import { useSearchParams } from "next/navigation";

const DRAFT_KEY = "btp_story_draft_v1";

const EMPTY_FORM = {
  title: "",
  contributorType: "",
  topic: "",
  summary: "",
  story: "",
  authorName: "",
  authorAge: "",
  promptId: "",
};
type FormState = typeof EMPTY_FORM;

const inputClass =
  "w-full p-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-accent/20 focus:border-accent outline-none transition-all";

function hasContent(f: FormState) {
  return Boolean(f.title.trim() || f.summary.trim() || f.story.trim());
}

export default function StoryForm() {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [consent, setConsent] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mediaFiles, setMediaFiles] = useState<{ images: File[]; video: File | null }>({ images: [], video: null });
  const [tracked, setTracked] = useState(false);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const searchParams = useSearchParams();
  const linkedPromptId = searchParams.get("prompt");
  const [draftState, setDraftState] = useState<"none" | "restored" | "saved">("none");
  const [showPrompts, setShowPrompts] = useState(false);
  const storyRef = useRef<HTMLTextAreaElement>(null);
  const draftLoaded = useRef(false);

  // Load topics (optional field: the form still works if this fails).
  useEffect(() => {
    fetchTopics({ activeOnly: true }).then(setTopics).catch((e) => console.error("Couldn't load topics:", e));
  }, []);

  // Community prompts (optional). A ?prompt= link from the homepage pre-selects one.
  useEffect(() => {
    fetchPrompts({ activeOnly: true })
      .then((list) => {
        setPrompts(list);
        if (linkedPromptId && list.some((p) => p.id === linkedPromptId)) {
          setForm((f) => ({ ...f, promptId: linkedPromptId }));
        }
      })
      .catch((e) => console.error("Couldn't load prompts:", e));
  }, [linkedPromptId]);

  // Restore a draft saved on this device.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = { ...EMPTY_FORM, ...JSON.parse(saved) } as FormState;
        if (hasContent(parsed)) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setForm(parsed);
          setDraftState("restored");
        }
      }
    } catch {
      /* storage unavailable or corrupted draft: start fresh */
    }
    draftLoaded.current = true;
  }, []);

  // Save the draft on this device as the contributor writes (text only, never files).
  useEffect(() => {
    if (!draftLoaded.current || submitted) return;
    const timer = setTimeout(() => {
      try {
        if (hasContent(form)) {
          localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
          setDraftState((s) => (s === "restored" ? s : "saved"));
        } else {
          localStorage.removeItem(DRAFT_KEY);
        }
      } catch {
        /* private browsing or storage full: drafts just aren't saved */
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [form, submitted]);

  const discardDraft = () => {
    if (!window.confirm("Discard this draft? This clears everything you've written.")) return;
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setForm(EMPTY_FORM);
    setDraftState("none");
  };

  const insertPrompt = (prompt: string) => {
    const textarea = storyRef.current;
    const addition = `${form.story.trim() ? "\n\n" : ""}${prompt}\n`;
    setForm((f) => ({ ...f, story: f.story.replace(/\s*$/, "") + addition }));
    requestAnimationFrame(() => {
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      textarea.scrollTop = textarea.scrollHeight;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return; // guard against double submission
    setError(null);

    if (!form.title.trim() || !form.story.trim()) {
      setError("Please add a title and your story.");
      return;
    }
    if (!form.contributorType) {
      setError("Please choose how sickle cell is part of your life, so readers understand your perspective.");
      return;
    }
    if (!consent) {
      setError("Please confirm the agreement at the bottom of the form.");
      return;
    }
    if (!navigator.onLine) {
      setError("You appear to be offline. Your writing is saved on this device: reconnect and try again.");
      return;
    }

    setIsSubmitting(true);
    try {
      const story = form.story.trim();
      const snippet = story.length > 150 ? story.substring(0, 150) + "..." : story;
      const finalName = form.authorName.trim() === "" ? "Anonymous" : form.authorName.trim();

      const newDocRef = doc(collection(db, "stories"));
      const { mediaUrls, videoUrl } = await uploadSubmissionMedia("stories", newDocRef.id, mediaFiles);

      const tracked = await submitWithTracking("story", newDocRef, {
        title: form.title.trim(),
        contributorType: form.contributorType,
        topic: form.topic || null,
        promptId: prompts.some((p) => p.id === form.promptId) ? form.promptId : null,
        summary: form.summary.trim() || null,
        snippet,
        story,
        authorName: finalName,
        authorAge: form.authorAge || "Prefer not to say",
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : null,
        videoUrl,
        status: STATUS.pending,
        consentGiven: true,
        createdAt: serverTimestamp(),
      }, form.title.trim());
      setTracked(tracked);
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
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
        <p className="text-gray-700 mb-3">
          Your story has been received and is <strong>waiting for review</strong>. It will appear on the
          site once a moderator has read and approved it.
        </p>
        <p className="text-gray-700 mb-3">Your voice matters here.</p>
        <SubmissionTrackingNote tracked={tracked} />
        <button
          onClick={() => {
            setForm(EMPTY_FORM);
            setMediaFiles({ images: [], video: null });
            setConsent(false);
            setDraftState("none");
            setSubmitted(false);
          }}
          className="px-6 py-2.5 rounded-full bg-accent text-white hover:bg-accent-hover transition-colors font-medium shadow-sm"
        >
          Share Another Story
        </button>
      </div>
    );
  }

  const words = countWords(form.story);
  const selectedPrompt = prompts.find((p) => p.id === form.promptId) ?? null;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6 max-w-xl mx-auto bg-white p-6 sm:p-8 rounded-2xl border border-gray-100 shadow-sm">
      <div className="p-4 bg-accent/5 border border-accent/10 rounded-xl text-sm text-gray-800 leading-relaxed">
        <p className="font-semibold text-gray-900 mb-1">Everyone&apos;s experience matters</p>
        <p>
          You don&apos;t need to live with sickle cell to share here. Parents, caregivers, family, friends,
          classmates, teachers, healthcare workers and advocates are all welcome. Tell it your own way:
          there&apos;s no right length or format.
        </p>
      </div>

      {draftState !== "none" && (
        <div className="flex items-center justify-between gap-3 text-sm p-3 rounded-xl bg-gray-50 border border-gray-200">
          <span className="text-gray-700" aria-live="polite">
            {draftState === "restored" ? "We've restored your unfinished draft." : "Draft saved on this device."}
          </span>
          <button type="button" onClick={discardDraft} className="font-semibold text-gray-700 underline hover:text-accent">
            Discard draft
          </button>
        </div>
      )}

      <div>
        <label htmlFor="contributorType" className="block text-sm font-medium text-gray-800 mb-1">
          How is sickle cell part of your life?
        </label>
        <select
          id="contributorType"
          required
          className={`${inputClass} appearance-none cursor-pointer`}
          value={form.contributorType}
          onChange={(e) => setForm({ ...form, contributorType: e.target.value })}
        >
          <option value="">Choose the closest fit</option>
          {CONTRIBUTOR_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.firstPerson}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-600 mt-1">This helps readers understand the perspective behind your story.</p>
      </div>

      <div>
        <label htmlFor="title" className="block text-sm font-medium text-gray-800 mb-1">
          Title
        </label>
        <input
          id="title"
          type="text"
          required
          maxLength={200}
          placeholder="Give your story a title"
          className={inputClass}
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
      </div>

      {topics.length > 0 && (
        <div>
          <label htmlFor="topic" className="block text-sm font-medium text-gray-800 mb-1">
            Topic <span className="text-gray-600 font-normal">(Optional)</span>
          </label>
          <select
            id="topic"
            className={`${inputClass} appearance-none cursor-pointer`}
            value={form.topic}
            onChange={(e) => setForm({ ...form, topic: e.target.value })}
          >
            <option value="">Not sure: let a moderator choose</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label htmlFor="summary" className="block text-sm font-medium text-gray-800 mb-1">
          Short description <span className="text-gray-600 font-normal">(Optional)</span>
        </label>
        <input
          id="summary"
          type="text"
          maxLength={300}
          placeholder="One or two sentences shown on the story card"
          className={inputClass}
          value={form.summary}
          onChange={(e) => setForm({ ...form, summary: e.target.value })}
        />
      </div>

      {selectedPrompt && (
        <div className="p-4 rounded-xl bg-secondary/5 border border-secondary/20 flex items-start justify-between gap-3">
          <p className="text-sm text-gray-800">
            <span className="font-semibold">You&apos;re answering:</span> &ldquo;{selectedPrompt.text}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setForm({ ...form, promptId: "" })}
            className="shrink-0 text-sm font-semibold text-gray-700 underline"
            aria-label="Stop answering this prompt"
          >
            Remove
          </button>
        </div>
      )}

      <div>
        <div className="flex items-end justify-between gap-3 mb-1">
          <label htmlFor="story" className="block text-sm font-medium text-gray-800">
            Your story
          </label>
          <button
            type="button"
            onClick={() => setShowPrompts((v) => !v)}
            aria-expanded={showPrompts}
            aria-controls="writing-prompts"
            className="text-sm font-semibold text-accent hover:text-accent-hover underline-offset-4 hover:underline"
          >
            {showPrompts ? "Hide writing prompts" : "Not sure where to start?"}
          </button>
        </div>

        {showPrompts && (
          <div id="writing-prompts" className="mb-3 p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-4">
            {prompts.length > 0 && (
              <div>
                <p className="text-sm font-semibold text-gray-800 mb-2">Answer a community prompt</p>
                <ul className="space-y-2">
                  {prompts.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, promptId: p.id })}
                        aria-pressed={form.promptId === p.id}
                        className={`w-full text-left text-sm px-3 py-2 rounded-lg border transition-colors ${
                          form.promptId === p.id
                            ? "bg-secondary/10 border-secondary text-gray-900"
                            : "bg-white border-gray-200 text-gray-800 hover:border-secondary"
                        }`}
                      >
                        {p.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
            <p className="text-sm font-semibold text-gray-800 mb-1">Or use these to shape your story</p>
            <p className="text-sm text-gray-700 mb-3">
              These are only suggestions. Tap one to add it to your story as a heading, or ignore them and write
              freely.
            </p>
            <ul className="flex flex-wrap gap-2">
              {GUIDED_PROMPTS.map((p) => (
                <li key={p}>
                  <button
                    type="button"
                    onClick={() => insertPrompt(p)}
                    className="text-left text-sm px-3 py-2 rounded-lg bg-white border border-gray-200 text-gray-800 hover:border-accent hover:text-accent focus-visible:ring-2 focus-visible:ring-accent outline-none transition-colors"
                  >
                    + {p}
                  </button>
                </li>
              ))}
            </ul>
            </div>
          </div>
        )}

        <textarea
          id="story"
          ref={storyRef}
          required
          maxLength={50000}
          aria-describedby="story-help"
          placeholder="Share what it really feels like..."
          className={`${inputClass} h-64 resize-y`}
          value={form.story}
          onChange={(e) => setForm({ ...form, story: e.target.value })}
        />
        <p id="story-help" className="text-xs text-gray-600 mt-1 flex justify-between gap-3">
          <span>Leave out names or details that could identify you or others if you want to stay anonymous.</span>
          <span className="shrink-0">{words} {words === 1 ? "word" : "words"}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="authorName" className="block text-sm font-medium text-gray-800 mb-1">
            Display name <span className="text-gray-600 font-normal">(Optional)</span>
          </label>
          <input
            id="authorName"
            type="text"
            maxLength={80}
            placeholder="Leave blank to stay anonymous"
            className={inputClass}
            value={form.authorName}
            onChange={(e) => setForm({ ...form, authorName: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="authorAge" className="block text-sm font-medium text-gray-800 mb-1">
            Age range <span className="text-gray-600 font-normal">(Optional)</span>
          </label>
          <select
            id="authorAge"
            className={`${inputClass} appearance-none cursor-pointer`}
            value={form.authorAge}
            onChange={(e) => setForm({ ...form, authorAge: e.target.value })}
          >
            <option value="">Prefer not to say</option>
            <option value="Under 18">Under 18</option>
            <option value="18-24">18-24</option>
            <option value="25-34">25-34</option>
            <option value="35-44">35-44</option>
            <option value="45-54">45-54</option>
            <option value="55+">55+</option>
          </select>
        </div>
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
        publicItems={[
          "your title",
          "short description",
          "your story",
          "your perspective",
          "the topic",
          "the prompt you answered, if any",
          "the display name you enter",
          "your age range",
          ...(SITE.mediaUploadsEnabled ? ["any photos or video"] : []),
        ]}
        checked={consent}
        mentionsMedia={SITE.mediaUploadsEnabled}
        onChange={setConsent}
      />

      <div aria-live="assertive">
        {error && <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-3">{error}</p>}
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
