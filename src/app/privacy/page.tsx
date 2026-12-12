import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/site";
import { recaptchaEnterpriseSiteKey } from "@/lib/firebase-config";

export const metadata: Metadata = {
  title: "Privacy | Beyond the Pain",
  description: "What Beyond the Pain collects when you share a story, tip or comment, and what is made public.",
};

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 pt-8 text-gray-700 leading-relaxed">
      <h1 className="text-4xl font-black tracking-tight text-gray-900 mb-4">Privacy</h1>
      <p className="text-lg mb-10">
        People share personal and health-related experiences here, so we try to collect as little as
        possible and to be clear about what becomes public.
      </p>

      <section className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">You don&apos;t need an account</h2>
        <p>
          You can read everything and share a story, tip or comment without signing up. We don&apos;t ask
          for your email address, phone number or real name.
        </p>
      </section>

      <section className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">What we store when you contribute</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>
            <strong>Stories:</strong> the title, your story, your perspective (for example, living with
            sickle cell or caring for someone), the name you enter, your age range if you choose one, any
            photos or video you add, and when you submitted it.
          </li>
          <li>
            <strong>Community tips:</strong> the title, details, category, the name you enter, any photos or
            video, and when you submitted it.
          </li>
          <li>
            <strong>Comments:</strong> the comment, the name you enter and when you posted it.
          </li>
          <li>
            <strong>Notes on the encouragement wall:</strong> the note, the name you enter, who you are (for example,
            a parent or a friend) if you choose, and when you sent it.
          </li>
          <li>
            <strong>Resource suggestions:</strong> the resource name, link, publisher, category and note you enter,
            your name if you give one, and when you sent it. Suggestions are never published: only moderators see them.
          </li>
          <li>
            <strong>Reports:</strong> what you reported, the reason you chose, any note you add, and when. Reports
            don&apos;t record who sent them, and only moderators see them.
          </li>
          <li>A record that you agreed to publication when you submitted.</li>
        </ul>
      </section>

      <section className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">What is public</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>
            Stories, tips and notes of encouragement become public only after a moderator approves them. Until
            then, only moderators can see them.
          </li>
          <li>Comments are public as soon as they are posted.</li>
          <li>
            If you leave the name field blank, you appear as <strong>Anonymous</strong>. Anything you write
            in the name field, or in your story, will be public, so please leave out details that could
            identify you or others if you want to stay anonymous.
          </li>
        </ul>
      </section>

      <section className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">Reactions, saved items and your submissions</h2>
        <p className="mb-3">
          The first time you react to a story, save something or send a submission, your browser is given a random
          anonymous ID. It isn&apos;t linked to your name, email or device, and we don&apos;t create it just because you
          visit.
        </p>
        <ul className="list-disc pl-6 space-y-2">
          <li>Your reactions and saved items are tied to that ID. Only you can see which stories you reacted to or saved.</li>
          <li>
            Submissions you send are privately linked to that ID so you can follow their progress on{" "}
            <Link href="/my-submissions" className="underline">My submissions</Link>. Only you and our moderators can see
            that link; it is never shown on the site.
          </li>
          <li>Stories show how many people reacted in total, never who reacted.</li>
          <li>
            Clearing your browser data, or using another browser or device, starts a new ID. Reactions, saved items and
            the submissions list from the old one can&apos;t be recovered.
          </li>
        </ul>
      </section>

      {SITE.mediaUploadsEnabled && <section className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">Photos and videos</h2>
        <p className="mb-3">
          Before a photo is uploaded, your browser re-creates it as a new image. This removes hidden
          information such as location (GPS), the date it was taken and the camera or phone used. Files are
          also given a random name, so the original file name is never stored.
        </p>
        <p>
          Videos are uploaded as they are and can contain hidden information, including location. If that
          concerns you, share photos instead or check your phone&apos;s camera location setting.
        </p>
      </section>}

      <section className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">Who can see submissions</h2>
        <p>
          A small number of moderators can see submissions that are waiting for review, as well as
          content that has been rejected or removed, together with the reason. Access is restricted to
          approved moderator accounts.
        </p>
      </section>

      <section className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">Where data is kept</h2>
        <p>
          Submissions are stored with Google Firebase. Photos and videos, and the website itself, are hosted
          by Vercel. Like most
          online services, these providers may keep standard technical logs (such as IP addresses) for
          security and reliability. We don&apos;t use advertising or analytics trackers on this site.
        </p>
      </section>

      {recaptchaEnterpriseSiteKey && (
        <section className="mb-10">
          <h2 className="text-2xl font-bold text-gray-900 mb-3">Protection against automated abuse</h2>
          <p>
            To stop scripts from flooding the site with fake submissions, reactions or reports, we use Firebase App
            Check with Google reCAPTCHA Enterprise. It runs quietly in the background (you won&apos;t be asked to
            solve a puzzle) and sends information about your device and browser to Google to check that a real
            browser is using this website. Google&apos;s{" "}
            <a href="https://policies.google.com/privacy" className="text-accent underline" rel="noopener noreferrer" target="_blank">
              Privacy Policy
            </a>{" "}
            and{" "}
            <a href="https://policies.google.com/terms" className="text-accent underline" rel="noopener noreferrer" target="_blank">
              Terms of Service
            </a>{" "}
            apply to it. We use it only for this protection.
          </p>
        </section>
      )}

      <section className="mb-10">
        <h2 className="text-2xl font-bold text-gray-900 mb-3">Removing your content</h2>
        {SITE.contactEmail ? (
          <p>
            To ask for something you shared to be changed or removed, email{" "}
            <a className="underline text-accent" href={`mailto:${SITE.contactEmail}`}>
              {SITE.contactEmail}
            </a>{" "}
            with the title of your story, tip or comment and roughly when you posted it. Because we
            don&apos;t collect contact details, we can&apos;t confirm who wrote a submission, so please
            include anything that helps us identify it.
          </p>
        ) : (
          <p>
            Because we don&apos;t collect contact details, please describe the content (its title and when
            you posted it) when asking for it to be removed.
          </p>
        )}
      </section>

      <p>
        See also our <Link href="/guidelines" className="underline text-accent">community guidelines</Link>.
      </p>
    </div>
  );
}
