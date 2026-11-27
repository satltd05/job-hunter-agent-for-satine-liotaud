# Demo script (about 6 minutes)

- **Live application:** https://job-hunter-agent-for-satine-liotaud.vercel.app (public access; private owner actions are unlocked from Settings)
- **Source code:** https://github.com/satltd05/job-hunter-agent-for-satine-liotaud

## Before the demo (10 minutes, once)

- [ ] Sign in to the live application.
- [ ] **My CV**: upload your CV (PDF or Word). Gemini reads it, then scores the 30 real HelloWork offers in the background (about a minute). Refresh **Jobs** to see the scores.
- [ ] Open the best-scored offer → **Start application** → **Generate** (French), so a Gemini letter is ready to show.
- [ ] Chrome: `chrome://extensions` → Developer mode → **Load unpacked** → the project's `extension` folder. In the popup → **Connection**: Dashboard URL `https://job-hunter-agent-for-satine-liotaud.vercel.app`, and the token from the dashboard (**Settings → Chrome extension**) → **Save** → **Test connection**.
- [ ] Open a HelloWork results tab, for example https://www.hellowork.com/fr-fr/emploi/recherche.html?k=marketing&l=Paris

## 1. Dashboard design (1 min)

- **Overview:** the fit dial on the best match, with its explanation and the skills you already have. The score distribution and offers per source.
- **Jobs:** filter by source, contract and minimum score; search a skill. Every offer shows where it came from ("Chrome extension").
- Mention: the production data is real (30 HelloWork offers), with no sample data.

## 2. Chrome extension (1.5 min)

- In the HelloWork tab: extension icon → **Scan this page** → preview → **Send to dashboard**.
- Open one offer and scan again: the full description is added.
- **Sync status**: the browser runs appear, labelled "Extension scan".
- Key point: it only reads pages you opened yourself, only when you click, never bypasses CAPTCHAs, and needs Chrome open. This is why it is separate from the cloud pipeline.

## 3. France Travail integration (1 min)

- **Sync status → Cloud: France Travail API**: the official *Offres d'emploi v2* API with OAuth2, scheduled by Vercel Cron at 07:00 and 16:00 Paris (06:00 and 15:00 UTC) without the laptop.
- Show the **"Awaiting authorization"** label and the run history: the integration is deployed and runs on schedule, but France Travail has not yet authorized the application's credentials (`invalid_client`). Once access is granted, offers flow in with no code change.
- Optionally show the code: `src/lib/france-travail.ts`, `vercel.json`.

## 4. Gemini AI (1.5 min)

- **My CV**: the profile Gemini extracted (skills, tools, languages, credible target roles).
- Open a well-scored offer: the 1–10 score, the explanation, and the skills you have vs. the missing ones, with a "Gemini" badge.
- Compare with a low score (a senior role) to show the scoring is calibrated.
- **Application assistant**: the tailored cover letter and the concrete CV suggestions. Click **PDF** to download the letter, ready for the site's application form.
- Gmail is not configured; the approval-gated Gmail flow exists in the code and its safety rules are unit-tested.

## 5. GitHub and Vercel deployment (1 min)

- GitHub repository: the code, README, docs and the **Actions** tab (CI: type-check, lint, 64 tests, build on every push).
- Vercel: the production URL; anonymous access is redirected to sign-in. The two daily cron jobs are declared in `vercel.json`.
- Data lives in Supabase (free plan), so the application works without your computer.

## If something fails live

| Problem | Say / do |
|---|---|
| Gemini busy (503) or quota reached | The app retries once, then uses a clearly labelled "Heuristic estimate" or template; quotas reset daily |
| A job site changed its layout | Scan another of the three verified sites (HelloWork, Meteojob, Indeed) |
| No internet | Show the GitHub code and this test report instead: [TESTING.md](TESTING.md) |
