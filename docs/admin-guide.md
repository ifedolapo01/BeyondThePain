# Running Beyond the Pain: a guide for admins

This guide covers looking after the site day to day: reviewing what people send, curating content, publishing changes and staying within the free plans. It assumes no coding. For technical setup, see the [README](../README.md).

---

## 1. Getting into the moderation desk

1. Go to `/admin/login` and sign in with your admin email and password.
2. You're signed out automatically after **5 minutes without activity**, to protect the desk on shared computers. The countdown is shown at the top.

**Adding another admin.** Signing in isn't enough: an account is only an admin if it's listed in Firestore.
1. Firebase console → **Authentication → Users**: add the person (or find them) and copy their **User UID**.
2. Firebase console → **Firestore** → collection `admins` → **Add document** → Document ID = that UID → add any field, for example `name: "Ada"`.

To remove an admin, delete their document in `admins`. Keep public sign-up switched off (Authentication → Settings → User actions → untick **Enable create (sign-up)**).

---

## 2. Reviewing what people send (the **Review** group)

Nothing a visitor sends appears publicly until an admin approves it. Comments are the exception: they appear straight away, and you can remove them.

| Section | What's in it | What you can do |
|---|---|---|
| **Stories** | New stories, published stories and their comments | Read in full, **Edit text** to fix typos or remove personal details, approve, reject with a private reason, feature on the homepage, archive, remove comments |
| **Community tips** | Practical tips from members | Approve, reject or archive |
| **Encouragement** | Short notes for the encouragement wall | Approve, reject or remove. The words can't be edited, only approved or not |
| **Reports** | Stories, comments and notes that readers have flagged | **Remove** the item (with a private reason) or **Keep it** (dismiss the reports). Reporters stay anonymous |

The number badges in the sidebar show what's waiting.

**Good practice**
- **Check for personal details** before approving: full names of other people, hospitals linked to named staff, addresses and phone numbers. Use **Edit text** to remove them; your edit is logged.
- **Medical claims:** stories are personal experiences, not advice. Reject or edit anything that tells readers to change their treatment. The site already shows a "not medical advice" note on every story.
- **Difficult stories are welcome.** Don't reject a story because it's sad or has no happy ending. Reject only for safety, privacy or the community guidelines (`/guidelines`).
- **Rejection reasons are private.** Only admins see them. The sender sees "Not published" on their *My submissions* page.

---

## 3. Curating content (the **Content** group)

| Section | Use it to |
|---|---|
| **Library** | Add trusted resources (each needs a named source and an `https://` link; clinical guidance needs a "last reviewed" date), and review resources suggested by the community |
| **Collections** | Group published stories around a theme. "Add suggested collections" creates the six themes from the brief as drafts. Add stories, put them in order, then tick **Published**. A collection with no published stories is hidden from readers automatically |
| **Awareness** | List real campaigns, events, awareness days, educational initiatives and partnerships. Tick **Highlight on the homepage** to show up to three current or upcoming ones there. Listings move to "Past" by themselves after their last day |
| **Topics** | The topics people choose when sharing a story. Turning one off hides it from new submissions but keeps it on existing stories |
| **Prompts** | Writing prompts. The homepage shows one active prompt a day |

**Only list real things.** Don't add example events, invented statistics or placeholder resources: every listing should exist and, ideally, link to its organiser.

**Timing:** changes to collections and awareness can take **about a minute** to show on their public list pages. A single story, collection or listing page updates straight away.

---

## 4. Records (the **Records** group)

- **Log:** every approval, rejection, edit, feature, removal and creation, newest first. Entries can't be edited or deleted, so there's always a record of who did what.
- **Insights:** private numbers for planning (submissions per month, outcomes, reactions, stories by perspective and topic). Nothing here is public, and there are no public leaderboards or popularity rankings anywhere on the site, on purpose.

---

## 5. Publishing changes to the site

**Code changes** are published by Vercel automatically when a pull request is merged into `main`. Allow a couple of minutes.

**Firestore security rules** are *not* published automatically. When a change mentions "deploy the rules", run this from the latest `main`:

```
git checkout main && git pull
npx firebase deploy --only firestore:rules --project beyond-the-pain
```

- If it fails with **"Release … already exists" (409)**, just run the same command again.
- If it fails with **"Ruleset is too complex to compile"**, the rules file has grown past Firebase's size limit. The local tests can't detect this, so send the error to your developer: the fix is to simplify the rules, not to change any settings.

---

## 6. Staying within the free plans

The site runs on free plans that can't be exceeded by accident: when a limit is reached, things stop working until the next day or period, but **you're never charged**.

### Firebase (Spark plan)

| Limit | Per day | What uses it most |
|---|---|---|
| Document reads | 50,000 | The **Stories** page reads every published story on each visit (it needs them all for search). Story pages, the homepage and the admin desk add a few reads each |
| Document writes | 20,000 | Submissions, reactions, saves, comments and admin actions. Rarely a concern |
| Stored data | 1 GiB | Text only (photos and videos aren't stored in Firebase) |

The limits reset daily (Pacific time). Check usage in the Firebase console → **Firestore → Usage**.

As a rough guide, with 100 published stories each Stories-page visit costs about 100 reads, so the daily allowance covers several hundred visits to that page plus everything else. **If reads regularly come close to the limit**, or the site passes about 500 stories, ask your developer to move story search to the server (noted in the README). Server-rendered pages (story pages, collections, awareness and the encouragement wall) already cache their reads to save allowance.

**If the limit is reached,** pages show "We couldn't load … right now. Please try again" until the allowance resets. They never wrongly show "nothing here".

### Vercel (Hobby plan)

- **Hosting:** generous for a community site; usage is under the project → **Usage** in the Vercel dashboard.
- **Photo and video uploads** (when switched on) use **Vercel Blob**. On Hobby, going over the Blob allowance **pauses uploads and file access for the rest of the 30-day period** instead of charging. Check Storage → your Blob store → **Usage**.

---

## 7. Optional features waiting to be switched on

| Feature | Status | How to switch it on |
|---|---|---|
| Photo and video uploads | Off | Connect a Vercel Blob store and set `NEXT_PUBLIC_MEDIA_UPLOADS_ENABLED=true` (README → *Photo and video uploads*) |
| App Check (bot protection) | Off | Follow [app-check-setup.md](app-check-setup.md) step by step |

---

## 8. If something goes wrong

| What you see | Likely cause | What to do |
|---|---|---|
| "We couldn't load … right now" on several pages | Firestore unreachable or the daily read limit reached | Check Firebase → Firestore → Usage. If the limit is reached, it resets the next day. Otherwise wait a few minutes and try again |
| A new section (e.g. collections or awareness) won't load after a release | Its rules weren't deployed | Run the rules deploy command in section 5 |
| Vercel → **Logs** says "App Check token unavailable" | The App Check server key in Vercel is missing or wrong | See the troubleshooting table in [app-check-setup.md](app-check-setup.md). Pages keep working; don't enforce App Check until this is fixed |
| Signed in but the desk says you're not an admin | Your UID isn't in the `admins` collection | Add it (section 1) |
| Someone asks for their story to be removed | — | Find it under **Stories**, archive it, and reply from the public contact address. Archived stories disappear from the site on the next page view |
