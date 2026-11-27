# Deployment guide (GitHub + Vercel, free tiers)

About 30–45 minutes the first time. Each integration is optional: deploy first, then add credentials one by one. The dashboard's **Settings → Integrations** panel shows what is connected.

## 1. Push the code to GitHub

The project is already a git repository with an initial commit.

1. Create an empty repository on github.com, for example `job-hunter-agent`. Private is recommended, since it is your personal tool.
2. In the project folder:

   ```bash
   git remote add origin https://github.com/<your-username>/job-hunter-agent.git
   git push -u origin main
   ```

GitHub Actions ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) then runs the type-check, lint, tests and build on every push.

## 2. Create the database (Supabase)

1. Go to [supabase.com](https://supabase.com) → **New project** (free plan). Pick the **Paris (eu-west-3)** region if offered.
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](../supabase/schema.sql), then click **Run**.
3. Go to **Project Settings → API** and copy:
   - the **Project URL** into `SUPABASE_URL`
   - the **service_role** secret key into `SUPABASE_SERVICE_ROLE_KEY`. Keep it secret: it is only ever used on the server.

## 3. Deploy on Vercel

1. Go to [vercel.com](https://vercel.com) → **Add New → Project** → import the GitHub repository. Vercel detects Next.js; keep the defaults.
2. Before clicking **Deploy**, open **Environment Variables** and add at least:

   | Name | Value |
   |---|---|
   | `OWNER_KEY` or existing `APP_PASSWORD` | Private owner access from Settings; public browsing stays open |
   | `CRON_SECRET` | a random string of 32+ characters (for example from a password generator) |
   | `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | from step 2 |

3. Apply `supabase/quotas.sql`, then deploy. Open `https://<project>.vercel.app` without signing in. Private controls can be unlocked from Settings with the owner key. Disable Vercel Authentication for the public production domain.

[`vercel.json`](../vercel.json) declares two cron jobs on `/api/cron/collect`, at 06:00 and 15:00 UTC (07:00/16:00 Paris in winter, 08:00/17:00 in summer). On the free Hobby plan each job runs once a day and may start at any minute within that hour. Check **Project → Settings → Cron Jobs** after deploying.

> After adding or changing an environment variable, redeploy (**Deployments → ⋯ → Redeploy**) for it to take effect.

## 4. France Travail API

1. Create an account on [francetravail.io](https://francetravail.io) → **Mon espace → Créer une application**.
2. Subscribe the application to the **"API Offres d'emploi v2"** API.
3. Copy the **identifiant client** into `FRANCE_TRAVAIL_CLIENT_ID` and the **clé secrète** into `FRANCE_TRAVAIL_CLIENT_SECRET`, in Vercel, then redeploy.
4. In the dashboard: **Settings → Search preferences** (keywords, departments, contract types) → **Sync status → Run France Travail sync now**.

The app uses the client-credentials flow with scope `api_offresdemploiv2 o2dsoffre`. If your application shows a different scope, set `FRANCE_TRAVAIL_SCOPE`.

## 5. Gemini

1. Open [Google AI Studio](https://aistudio.google.com) → **Get API key → Create API key**.
2. Add it as `GEMINI_API_KEY` in Vercel and redeploy.
3. Upload your CV again (**My CV**) so the profile is extracted by Gemini, then use **Re-score everything**.

Default models: `gemini-3.5-flash-lite` for scoring (generous free quota) and `gemini-3.6-flash` for cover letters, which falls back to the scoring model if needed. A request that gets a temporary "high demand" (503) answer is retried once automatically. Free-tier limits are per project and change over time; see your limits at [aistudio.google.com/rate-limit](https://aistudio.google.com/rate-limit). When the quota runs out, scoring pauses and resumes on the next sync.

## 6. Gmail (drafts and approved sending)

1. In [Google Cloud Console](https://console.cloud.google.com), create a project, then go to **APIs & Services → Library** and enable the **Gmail API**.
2. **OAuth consent screen** (Google Auth Platform):
   - User type **External**, app name "Job Hunter Agent", your email as support and developer contact.
   - **Audience → Test users**: add your own Gmail address.
   - **Data access → Add scopes**: `.../auth/gmail.compose`, `openid`, `email`.
3. **Credentials → Create credentials → OAuth client ID → Web application**:
   - Authorized redirect URI: `https://<project>.vercel.app/api/gmail/callback`. Add `http://localhost:3000/api/gmail/callback` too for local use.
4. Copy the client ID and secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, then redeploy.
5. In the dashboard: **Settings → Gmail → Connect Gmail**.

While the OAuth app stays in **Testing** mode, Google expires its access after 7 days. Just click **Connect Gmail** again; nothing else is lost. That is fine for a personal tool, and no Google verification is needed.

How sending works: **Save as Gmail draft** only creates a draft. **Review and send** opens a dialog showing the recipient, subject, message and attachments. The email is only sent after you tick the approval box. The server also checks that the content is exactly what you reviewed, and refuses to send sample (fictional) offers.

## 7. Chrome extension

1. In the dashboard, open **Settings → Chrome extension** and copy the **Dashboard URL** and **Extension token**.
2. Install the extension ([`extension/README.md`](../extension/README.md)), open its popup → **Connection**, paste both values → **Save** → **Test connection**.

## 8. Smoke test after deployment

- [ ] **Settings → Integrations**: every configured item is green.
- [ ] **Settings → Sample data → Load**, then the overview shows 12 sample offers. Remove them afterwards.
- [ ] **My CV**: upload; the profile shows a "Gemini" badge.
- [ ] **Sync status → Run France Travail sync now**: offers found, run listed as Success.
- [ ] Extension: scan a HelloWork results page and send; the run appears under Sync status.
- [ ] Open an offer → **Start application → Generate → Save as Gmail draft**; the draft appears in Gmail.
- [ ] The next day, **Sync status** shows a run with trigger "Scheduled".

## Troubleshooting

| Symptom | Fix |
|---|---|
| Private actions unavailable | Configure an owner key and unlock the workspace from Settings; public browsing needs no key |
| Data disappears on Vercel | Supabase isn't configured; the app falls back to temporary storage |
| France Travail "authentication failed (401)" | Check the ID/secret and that the app is subscribed to *Offres d'emploi v2* |
| Gemini "quota" in Sync status | Free quota reached; scoring resumes later, or use **Quick score without Gemini** |
| Gmail "session expired" | Reconnect Gmail (Testing-mode tokens last 7 days) |
| Extension "Invalid extension token" | Copy the token again from Settings (it changes if `APP_PASSWORD` changes) |
| Extension finds nothing on Welcome to the Jungle | Sign in to WTTJ first, open a results page or an offer, then Scan |
