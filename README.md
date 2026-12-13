# Beyond the Pain

**Beyond the Pain** is a community platform where people living with sickle cell disease, and everyone whose life has been touched by it (parents, caregivers, family, friends, classmates, teachers, healthcare professionals and advocates), can share their experiences, find resources and better understand one another.

## Tech stack

- **Framework:** Next.js 16 (App Router) with React 19 and the React Compiler
- **Styling:** Tailwind CSS v4, Framer Motion
- **Backend:** Firebase Firestore and Authentication (Spark plan); media in Vercel Blob. The website is hosted on Vercel.

## Getting started

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The Firebase web config lives in `src/lib/firebase.js` (these values are public by design; security comes from the rules below).

### Local development against emulators (no real data)

```bash
npx firebase emulators:start --only firestore,auth --project demo-beyond-the-pain
NEXT_PUBLIC_FIREBASE_EMULATORS=true npm run dev
```

## Stories: perspectives and topics

- Every new story records **who shared it** (`contributorType`: Sickle Cell Warrior, Parent or Guardian, Caregiver, Family Member, Friend or Partner, Classmate or Teacher, Healthcare Professional, Advocate, Other) and optionally a **topic**.
- Older stories keep their original `category` (Patient / Caregiver / Observer). It is shown as Sickle Cell Warrior / Caregiver / Other Perspective, and admins can re-label any story in the admin desk (open a story → *Perspective & topic*).
- **Topics** live in the `topics` collection and are managed in the admin desk → **Topics** tab (add the 11 suggested ones in one click, rename, reorder, turn on/off).
- The stories page loads all published stories once and searches/filters/sorts in the browser. This is simple and makes search cover every story; past roughly 500 stories, move to server-side pagination.
- **Story pages are rendered on the server** (`src/app/stories/[id]/page.tsx`) on every request, reading Firestore's REST API *without signing in*, so the security rules decide what can be shown: pending, rejected and archived stories return a real 404, and a moderation decision applies to the very next view (nothing is cached). The story text, title and link-preview tags arrive with the HTML; reactions, comments, saving and related stories load in the browser as before. Signed-in admins following a link to a hidden story get a read-only preview (`not-found.tsx`), loaded with their own credentials. Published stories are listed in `sitemap.xml` (refreshed hourly).
- Unfinished stories are saved as drafts in the contributor's own browser (no account needed).

## Community engagement

- **Reactions** ("I Relate", "This Helped Me", "Thank You for Sharing", "Sending Love") and **bookmarks** need no sign-up. The first time a visitor reacts or saves, the site signs them in with a silent anonymous Firebase account. Each visitor can turn each reaction on or off once per story; the rules require the visitor's reaction record and the story's counters to change together, so counts can't be inflated by repeated clicks. Stories show totals only, never who reacted.
- Saved stories and tips live under `users/{uid}/bookmarks` and are visible only to that browser (the **Saved** page). Clearing browser data loses them.
- **Community highlights**: admins feature or unfeature published stories in the admin desk (Published view → *Feature*). The homepage shows up to three, newest featured first, and falls back to the latest story when none are featured. Each change is logged in `moderationLog`.
- **Writing prompts** live in the `prompts` collection and are managed in the admin desk → **Prompts** tab. The homepage shows one active prompt per day; contributors can answer any active prompt, and the story links back to it.
- Older Empathy/Strength reaction counts are kept and included in totals.
- Not included, on purpose: leaderboards, streaks and per-contributor milestones (contributors are anonymous, and the site avoids competitive mechanics).
- Known limit: someone scripting many anonymous accounts could react once per account. Firebase App Check would close that gap later.

### Encouragement wall

- `/encouragement` shows short notes (10–500 characters) of hope, kindness and lessons learned. Anyone can leave one, with an optional name and perspective; no account is needed.
- Notes are **pre-moderated** like stories and tips: they're `pending` until an admin approves them in the admin desk → **Encouragement**. Admins can approve, reject (with a private reason) or later remove a note, but the rules don't let anyone change a note's words. Every decision goes in the moderation log.
- Senders can follow their note on **My submissions**, and readers can **report** a published note; reports appear in the admin desk → **Reports**.
- The page is rendered on the server on every request (like story pages), so an approval or removal shows on the next view. There are no likes, counts or rankings on notes, on purpose.
- Each story ends with a quiet line pointing to the wall and to emotional-support resources. Stories never get forced upbeat messages: some experiences don't end happily.
- Scale: the wall loads up to 500 notes and sorts them on the server, so no composite index is needed. Add paging if it grows beyond that.

### Story collections

- `/collections` lists curated groups of stories around shared experiences (for example "Growing Up with Sickle Cell" or "What I Wish My Teachers Knew"); `/collections/<slug>` shows one collection's stories in the order an admin chose.
- Admins manage them in the admin desk → **Collections**: create, edit the title and description, search published stories to add, reorder or remove them, publish or move back to drafts, reorder collections, and delete (the stories themselves are never touched). "Add suggested collections" creates the six themes from the brief as empty drafts. Creating, editing and deleting are written to the moderation log.
- Stored in `storyCollections/{slug}` (title, description, up to 50 story IDs, order, status `draft`/`published`). Only admins can write; readers can only read published collections, and the web address (slug) never changes after creation, so links keep working.
- Readers only ever see published stories: a collection skips stories that were later archived or removed, and a collection with no published stories isn't shown at all (its page is a 404). Admins see such stories flagged in the editor.
- Story pages show "Part of: …" links to the collections that include them, and the stories page has an "Explore collections" strip.
- Caching (to stay within the free Firestore read allowance): the list of published collections is cached for a minute, and the overview page reuses story reads for up to 5 minutes. A single collection's page always reads fresh, so a removed story disappears from it on the next view.

### Awareness and events

- `/awareness` lists awareness campaigns, community events, awareness days, educational initiatives and community partnerships, grouped into **Happening now**, **Coming up**, **Ongoing** (no fixed dates) and **Past** (the 24 most recent), with a filter by type that works without JavaScript.
- Each listing has its own page (`/awareness/<id>`) with dates, time, place, organiser, details and an optional `https://` link for more information. Dated listings that haven't ended offer **Add to calendar**: a standard `.ics` file from `/awareness/<id>/calendar`.
- Admins manage listings in the admin desk → **Awareness**: create and edit, publish or keep as a draft, highlight on the homepage, and delete (with confirmation). Creating, editing and deleting are written to the moderation log. Nothing is pre-filled: only real campaigns and events should be listed, ideally linking to the organiser.
- The homepage shows up to three highlighted listings while they're current or upcoming (soonest first), and nothing when there are none.
- "Today" is the UTC date: a listing moves to Past the day after its last day.
- Stored in `initiatives/{id}`. Only admins can write; the public can read published listings only. Rules check every field (types, lengths, real-looking dates, end not before start, `https://` links).
- Caching: the public list is cached for a minute; a listing's own page and its calendar file always read fresh.

## Resource centre

`/resources` has two clearly separated areas:

- **Resource library** (`library` collection): curated by admins in the admin desk → **Library** tab.
  - Every entry has a title, description, category (the 10 from the brief), one or more audiences, a type, a named source and an `https://` link. Publication and last-reviewed dates are optional.
  - Each entry is labelled as *General education*, *Professional medical guidance* or *Support service*. The rules require a last-reviewed date on medical guidance.
  - Readers can search and filter by category, audience and type. They also get featured entries, a detail page (`/resources/{id}`) with related resources, and bookmarks.
  - Entries are archived, not deleted. Feature, archive and restore actions are logged in `moderationLog`.
- **Community tips** (`resources` collection, `/resources?view=tips`): personal experience from members, moderated as before and labelled "Personal experience".
- **Suggestions**: anyone can suggest a library resource at `/submit?type=suggest`. Suggestions go to a private `resourceSuggestions` queue and never publish themselves. An admin either declines a suggestion or uses it to start an entry they write and check themselves.
- The library starts empty, and no resources are pre-loaded. Add entries from sources you have checked.

## Moderation desk

The admin desk (`/admin`) has a sidebar grouped into **Review** (Stories, Community tips, Encouragement, Reports), **Content** (Library, Collections, Awareness, Topics, Prompts) and **Records** (Log, Insights). Badges show what's waiting. On phones the sidebar becomes a scrollable row. **[docs/admin-guide.md](docs/admin-guide.md) explains day-to-day running for admins**, including the free-plan limits.

- **Stories / Community tips:** filter by Pending, Published, Archived & rejected (and Removed comments for stories), then approve or reject. **Edit text** fixes typos or removes personal details before approval; every edit is logged with an optional note. Published stories can be featured.
- **Encouragement:** approve, reject or remove notes for the wall (the words can't be edited).
- **Reports:** readers can report a published story, comment or encouragement note (reasons: private details, hurtful or unsafe, risky medical advice, spam, other). Reports are grouped by item. **Remove** archives the item with a private reason; **Keep it** dismisses the reports.
- **Library, Collections, Awareness, Topics, Prompts:** content management (see the sections above).
- **Log:** the append-only `moderationLog`, newest first, filterable by action.
- **Insights:** admin-only numbers: submissions per month, story outcomes, reactions by type, stories by perspective and topic, library and tip categories, and the most-reacted stories (to help choose highlights). Nothing here is public.

## My submissions

Contributors can follow their stories, tips and resource suggestions at `/my-submissions`, without an account.

- When something is submitted, the browser's anonymous ID is recorded in a private `<submission>/private/owner` document (`{ uid, status }`), and an entry is added to `users/{uid}/submissions`.
- Only that visitor and admins can read either. Admin decisions update the owner `status`.
- The submission document itself stays private until it's published, so moderators' reasons are never shown to the sender.
- The rules only allow an owner record in the same write that creates a new pending submission, so nobody can claim someone else's.
- If anonymous sign-in is unavailable, or the rules aren't deployed yet, the submission is sent without tracking and nothing breaks.

## Reading data in the browser

Browser code reads Firestore through `getDocsOnline` / `getDocOnline` in `src/lib/firestore-read.ts`, not the SDK's `getDocs` / `getDoc` directly. The SDK quietly answers from its (empty) cache when the server can't be reached, which made pages say "nothing here yet" while offline. The wrappers throw an `unavailable` error instead, so pages show "couldn't load, try again", while still including the visitor's own just-made changes. Use them for any new reads.

## Content moderation model

| Content | Who can create | Goes live |
|---|---|---|
| Stories | Anyone (no account) | After an admin approves it |
| Community tips/resources | Anyone (no account) | After an admin approves it |
| Comments | Anyone (no account) | Immediately; readers can report, admins can archive |

Every document carries a `status`: `pending`, `published`, `rejected` or `archived`. The public can only read `published` content. Every approve, reject and archive is recorded in the append-only `moderationLog` collection.

Negative ("Be Wary") reviews of named hospitals or providers are no longer accepted from the public.

## Security rules

Rules live in this repo and are the source of truth:

- `firestore.rules`: Firestore access
- `storage.rules`: the legacy Firebase Storage bucket (only used if the project is ever upgraded to Blaze)
- `firestore.indexes.json`: composite indexes for the public queries

Run the tests:

```bash
npm run test:rules   # security rules against local emulators (needs Java 11+)
npm run test:unit    # upload policy enforced by /api/upload
```

The tests use the `demo-beyond-the-pain` project ID, so they never touch the live project.

## Admins

Being signed in is **not** enough to be an admin. An account is an admin only if a document exists at `admins/{uid}` in Firestore. To add one:

1. Firebase console → Authentication → Users: find (or add) the user and copy their **User UID**.
2. Firestore → Start collection `admins` → Document ID = that UID → add any field (e.g. `name: "Main admin"`).

Keep public sign-up disabled: Authentication → Settings → User actions → untick **Enable create (sign-up)**.

## Deploying the Phase 0 changes (order matters)

Public pages now only show content whose `status` is `published`, and existing content has no `status` yet. Follow this order to keep the gap short:

1. **Create your admin document** (see above).
2. **Deploy the website** (push to the branch Vercel deploys).
3. **Deploy Firestore rules and indexes:**
   ```bash
   npx firebase login
   npx firebase deploy --only firestore:rules,firestore:indexes --project beyond-the-pain
   ```
   - If asked whether to delete indexes that aren't in `firestore.indexes.json`, answer **No**.
   - New indexes can take a few minutes to build; public lists may briefly show an error until they finish.
4. **Run the one-time setup:** sign in at `/admin`. A yellow "One-time setup" card shows how much existing content needs updating. Click **Update**. Existing stories, resources and comments are marked as published; legacy negative hospital reviews move to **Pending** for review. Nothing is deleted.

## Deploying the Phase 2 changes

1. Firebase console → **Authentication** → **Sign-in method** → enable **Anonymous**. Without it, reacting and saving show a friendly "not available" message.
2. Deploy the rules and indexes together with the code: `npx firebase deploy --only firestore:rules,firestore:indexes` (adds the featured-stories index).
3. In the admin desk → **Prompts**, add the suggested prompts (or your own). The homepage prompt card stays hidden until at least one is active.

## Deploying the Phase 3 changes

1. Deploy the rules with the code: `npx firebase deploy --only firestore:rules --project beyond-the-pain` (adds `library` and `resourceSuggestions`; no new indexes).
2. In the admin desk → **Library**, add your first resources.

## Deploying the Phase 4 changes

1. Deploy the rules with the code: `npx firebase deploy --only firestore:rules --project beyond-the-pain` (adds `reports`, submission ownership and `users/{uid}/submissions`; no new indexes).
2. Anonymous sign-in must stay enabled. It's also used for "My submissions" now.

## Deploying the encouragement wall

1. Deploy the rules with the code: `npx firebase deploy --only firestore:rules --project beyond-the-pain` (adds the `encouragement` collection, lets notes appear on "My submissions" and lets readers report notes; no new indexes).
2. Until the rules are deployed, the wall shows "We couldn't load the encouragement wall" and sending a note fails, so deploy them as soon as the code is live.

## Deploying story collections

1. Deploy the rules with the code: `npx firebase deploy --only firestore:rules --project beyond-the-pain` (adds the `storyCollections` collection and the `create`/`delete` log actions; no new indexes).
2. Until the rules are deployed, `/collections` can't load and the admin **Collections** section can't save, but story pages and the stories page keep working (the collection links are optional).
3. In the admin desk → **Collections**, add the suggested collections (or your own), add stories, and publish.

## Deploying awareness and events

1. Deploy the rules with the code: `npx firebase deploy --only firestore:rules --project beyond-the-pain` (adds the `initiatives` collection; no new indexes).
2. Until the rules are deployed, `/awareness` can't load and the admin **Awareness** section can't save; the homepage simply doesn't show highlights.
3. In the admin desk → **Awareness**, add your first listings.

## Photo and video uploads (Vercel Blob)

Firebase Storage needs the paid Blaze plan (since February 2026), so new uploads go to **Vercel Blob** on the free Hobby allowance instead. On Hobby, going over the allowance **blocks Blob access for the rest of the 30-day period rather than billing you**. Check the current limits under Storage → your Blob store → Usage in the Vercel dashboard.

How it works:

- The browser strips photo metadata, then asks `/api/upload` for a 10-minute upload token. The route only allows `stories|resources/<doc id>/<random uuid>.(jpg|mp4|webm)`, JPEG photos ≤ 5 MB and videos ≤ 25 MB, and never overwrites.
- Files go straight from the browser to Blob; the route never handles file contents.
- Firestore rules only accept media URLs on `*.public.blob.vercel-storage.com` inside the submission's own folder.
- Videos load only their first frame until someone presses play, to save transfer allowance.

To switch uploads on:

1. Vercel dashboard → your project → **Storage** → **Create** → **Blob**, and connect it to the project. This adds `BLOB_READ_WRITE_TOKEN` automatically.
2. Project → Settings → **Environment Variables**: add `NEXT_PUBLIC_MEDIA_UPLOADS_ENABLED` = `true`.
3. Redeploy. Until both are in place, the upload controls stay hidden and text submissions work as normal.

For local development, run `npx vercel env pull .env.local`, or copy both variables into `.env.local`.

Photos uploaded before this change live in the old Firebase Storage bucket, which a Spark-plan project can no longer serve. They will show as broken images until the project is upgraded or they are re-uploaded. `storage.rules` is kept for that bucket.

## Firebase App Check (bot protection)

App Check makes Firebase accept only requests that come from this website, not from scripts calling the database directly. It uses invisible reCAPTCHA Enterprise (no puzzles for readers) and works on the free Spark plan. **Nothing changes until the environment variables below are set**, and nothing is blocked until you press *Enforce*, so it can be rolled out safely.

| Variable (Vercel → Settings → Environment Variables) | What it is | Secret? |
| --- | --- | --- |
| `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` | reCAPTCHA Enterprise site key; turns App Check on in browsers | No (public by design) |
| `FIREBASE_SERVICE_ACCOUNT` | Whole JSON of a Firebase service-account key; lets the server's story pages, sitemap and upload check pass App Check | **Yes**: mark it *Sensitive*, never commit it, never prefix with `NEXT_PUBLIC_` |
| `APP_CHECK_ENFORCE_UPLOADS` | `true` to refuse upload requests without a valid App Check token (step 6) | No |

### Setting it up

**Step-by-step guide with checks and troubleshooting: [docs/app-check-setup.md](docs/app-check-setup.md).** Summary:

1. **Create the reCAPTCHA key.** Google Cloud console → *Security* → *reCAPTCHA* (choose the `beyond-the-pain` project; enable the API if asked) → *Create key*: type **Website**, domain `beyondthepain.vercel.app`, and leave **"Use checkbox challenge" unticked**. Copy the key ID.
2. **Register it with App Check.** Firebase console → *App Check* → *Apps* → the web app → **reCAPTCHA Enterprise** → paste the key ID → *Save*.
3. **Create the server key.** Firebase console → ⚙ *Project settings* → *Service accounts* → *Generate new private key*. Keep the downloaded file private (it grants admin access to the project). The site uses it only to obtain App Check tokens; database reads still go through the security rules as an anonymous visitor.
4. **Add the variables in Vercel** (Production): `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY` = the key ID, and `FIREBASE_SERVICE_ACCOUNT` = the entire contents of the JSON file. Redeploy. Then delete the downloaded JSON file from your computer.
5. **Watch, don't block (a few days).** Firebase console → *App Check* → *APIs* → *Cloud Firestore* shows how many requests are *verified*. Nearly all should be; a few unverified ones are normal (old tabs, blockers, bots).
6. **Enforce.** In the same place, *Cloud Firestore* → **Enforce**. Requests without a valid token are then refused. If photo/video uploads are on, also set `APP_CHECK_ENFORCE_UPLOADS=true` in Vercel and redeploy.

**Undo:** *Unenforce* in the Firebase console takes effect within minutes; removing the variables and redeploying turns App Check off completely.

**Good to know**
- Leave enforcement for *Authentication* off for now; Firestore is what needs protecting.
- Vercel *preview* deployments use other domains that aren't on the reCAPTCHA key, so once Firestore is enforced, previews can't load data. Production is unaffected.
- Local development uses the emulators, where App Check is always off.
- If the server key is wrong or revoked, the server logs "App Check token unavailable" and reads without a token, so pages keep working until App Check is enforced on Firestore. Fix the key before enforcing.
- The privacy page gains a short reCAPTCHA notice automatically once the site key is set.

## Privacy

- Contributors don't need an account and aren't asked for an email.
- Photos are re-encoded in the browser before upload, which removes location (GPS), camera and date metadata; all uploads get random file names. Videos are uploaded as-is (contributors are warned).
- Reacting or saving creates an anonymous browser ID; it is never created just by visiting.
- See `/privacy` and `/guidelines` on the site.

## License

MIT
