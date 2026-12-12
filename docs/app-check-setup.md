# Turning on App Check (reCAPTCHA) — step-by-step

App Check stops scripts and bots from using the Beyond the Pain database directly. Only visits made through the website itself are let through. Readers won't notice anything: it uses invisible reCAPTCHA, with no puzzles or "I'm not a robot" boxes.

**You can do this whenever you're ready.** Until you finish step 4, the site works exactly as it does now. Until you finish step 6, nothing is ever blocked.

- **Time needed:** about 20 minutes, then a few days of waiting before the last step.
- **Cost:** free on the current Spark plan. No billing account is needed.
- **You'll need to sign in to:** the Google account that owns the Firebase project, and Vercel.

---

## Checklist

- [ ] 1. Create the reCAPTCHA key
- [ ] 2. Connect the key to App Check in Firebase
- [ ] 3. Download the server key
- [ ] 4. Add both keys to Vercel and redeploy
- [ ] 5. Check that it's working (then wait a few days)
- [ ] 6. Switch on enforcement

---

## 1. Create the reCAPTCHA key

1. Go to **https://console.cloud.google.com/security/recaptcha**.
2. At the top of the page, make sure the selected project is **beyond-the-pain**. If it isn't, click the project name and pick it.
3. If you're asked to **enable the reCAPTCHA Enterprise API**, click **Enable** and wait for it to finish.
4. Click **Create key** (or **+ Create key**) and fill in:
   - **Display name:** `Beyond the Pain website`
   - **Platform / Application type:** **Website**
   - **Domains:** add `beyondthepain.vercel.app`. If the site also has its own domain, add that too.
   - **"Use checkbox challenge":** leave this **unticked**. App Check only works with the invisible kind.
5. Click **Create**.
6. Copy the **key ID**: a long string of letters and numbers shown for the new key. Paste it somewhere handy; you need it in steps 2 and 4.

> This key is not a secret. It ends up in the website's code, and that's how reCAPTCHA is designed to work.

## 2. Connect the key to App Check in Firebase

1. Go to **https://console.firebase.google.com/project/beyond-the-pain/appcheck**.
2. Open the **Apps** tab. You'll see the web app listed.
3. Click the web app, then choose **reCAPTCHA Enterprise**.
4. Paste the **key ID** from step 1 into the site key box. Leave the token time-to-live at its default.
5. Click **Save**.

## 3. Download the server key

The website builds story pages on its own server, so the server needs its own way to pass App Check.

1. Go to **https://console.firebase.google.com/project/beyond-the-pain/settings/serviceaccounts/adminsdk**. That's ⚙ Project settings → Service accounts.
2. Click **Generate new private key**, then **Generate key**. A `.json` file downloads.

> ⚠️ **This file is a master key to the whole Firebase project.** Don't email it, put it in a chat, or add it to the code. You'll paste it into Vercel once in step 4, then delete it.

## 4. Add both keys to Vercel and redeploy

1. Go to **https://vercel.com/dashboard**, open the **Beyond the Pain** project, then **Settings** → **Environment Variables**.
2. Add the first variable:
   - **Key:** `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY`
   - **Value:** the key ID from step 1
   - **Environments:** tick **Production**
   - Click **Save**.
3. Add the second variable:
   - **Key:** `FIREBASE_SERVICE_ACCOUNT`
   - **Value:** open the `.json` file from step 3 in a text editor (Notepad or TextEdit). Select **all** of it, from the first `{` to the last `}`, copy it and paste it in.
   - **Environments:** tick **Production**
   - Turn on **Sensitive** if the option is shown.
   - Click **Save**.
4. Redeploy so the new settings take effect: **Deployments** tab → the most recent production deployment → **⋯** menu → **Redeploy**.
5. Once the redeploy shows **Ready**, **delete the `.json` file** from your computer (and empty the Recycle Bin or Trash).

> Spelling matters: copy the two variable names exactly as written above.

## 5. Check that it's working

1. Open **https://beyondthepain.vercel.app** and click around: open a story, react to one, open Resources.
2. Open **https://beyondthepain.vercel.app/privacy**. A new section called **"Protection against automated abuse"** should be there. That confirms the site key is active.
3. Open any story and check that the story text loads normally. That confirms the server key works.
4. In Firebase, go to **App Check** → **APIs** tab → **Cloud Firestore**. Within an hour or so, requests start appearing, split into **verified** and **unverified**.

**Now wait a few days** while people use the site normally. Most requests should be **verified**. A small share of unverified ones is normal: old open tabs, privacy extensions and bots.

## 6. Switch on enforcement

Only do this once step 5 shows mostly verified requests.

1. In Firebase: **App Check** → **APIs** → **Cloud Firestore** → **Enforce**, then confirm.
2. It can take up to about 15 minutes to take full effect. Afterwards, open the site and check that stories, reactions and comments still work.
3. **Only if photo and video uploads are switched on:** in Vercel → Settings → Environment Variables, add `APP_CHECK_ENFORCE_UPLOADS` with the value `true` (Production), then redeploy as in step 4.

Leave **Authentication** unenforced. Firestore is the part that needs protecting.

---

## If something goes wrong

**To undo quickly:** Firebase → App Check → APIs → Cloud Firestore → **Unenforce**. Everything works again within minutes. To switch App Check off completely, also delete the two Vercel variables from step 4 and redeploy.

| What you see | Likely cause | Fix |
| --- | --- | --- |
| No "Protection against automated abuse" section on the Privacy page | The site key variable is missing or misspelt, or you didn't redeploy | Check the variable name in step 4, then redeploy |
| Vercel → **Logs** says **"App Check token unavailable; reading Firestore without one"** | The server key is incomplete, malformed or was deleted in Firebase. Pages keep working until you enforce App Check on Firestore, then story pages and the wall stop loading | Paste the **whole** JSON file again (step 4). If you deleted that key in Firebase, generate a new one (step 3). Fix this before enforcing |
| After enforcing, stories, comments or reactions stop loading for everyone | The reCAPTCHA key's domain list doesn't include the address people use | Add that domain to the key (step 1), or click **Unenforce** while you fix it |
| Preview links from Vercel (not the main site) stop loading data after enforcing | Expected: preview addresses aren't on the reCAPTCHA key | Nothing to fix; the main site is unaffected |
| Lots of **unverified** requests in step 5 | Could be bots, which App Check will block once enforced, or a domain missing from the key | Check the key's domains (step 1) before enforcing |

**If the server key ever leaks:** go to Google Cloud console → **IAM & Admin** → **Service accounts** → the `firebase-adminsdk` account → **Keys**, delete the leaked key, then repeat steps 3 and 4 with a new one.
