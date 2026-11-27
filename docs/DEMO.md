# Demo script (about 6 minutes)

A walkthrough that covers the five evaluation criteria in order. Prepare it once the day before (see "Before the demo").

## Before the demo

- [ ] Dashboard deployed and signed in (or `npm run dev` locally).
- [ ] Your real CV uploaded (**My CV**).
- [ ] At least one France Travail sync done (**Sync status → Run France Travail sync now**), so real offers are there.
- [ ] Chrome extension installed and connected (**Test connection** says "Connected").
- [ ] A HelloWork or Indeed results tab open for your keywords.
- [ ] Optional: **Settings → Load sample data**, if you want guaranteed variety. Every sample offer shows a "Sample data" badge; say so.
- [ ] Gmail connected, and a recipient you control for the draft (for example your own address).

## 1. Dashboard design (1 min)

Open the **Overview**:

- The "Best match right now" panel: the fit dial (1–10), the reasons, and the skills you already have.
- The two collection pipelines on the right: **cloud** (France Travail, automatic) vs **browser** (Chrome extension, needs Chrome open).
- The score distribution and offers per source.
- **Jobs**: filter by source, contract, minimum score, status; search a skill.

## 2. France Travail integration (1 min)

**Sync status**:

- The official *Offres d'emploi v2* API with OAuth2 (client credentials), scheduled by Vercel Cron at 07:00 and 16:00 Paris time, even with the laptop off.
- Click **Run France Travail sync now**. The run appears in the history with offers found, new and scored.
- Show **Settings → Search preferences**: keywords, departments and contract types drive the API query.

## 3. Browser extension (1.5 min)

In the HelloWork/Indeed tab, click the extension icon:

- **Scan this page** → preview of the offers found → **Send to dashboard**.
- Open one offer page and scan again: the full description is added, and the score is recomputed with more detail.
- Back in **Sync status**, the browser run is listed.
- Key point: it only reads pages you opened yourself when you click, never bypasses CAPTCHAs, and stops on security checks.

## 4. Gemini AI (1.5 min)

Open a well-scored offer (**Jobs → best fit first**):

- **Fit with your CV**: score, explanation, skills you have and skills missing, with a "Gemini" badge.
- **My CV**: the profile Gemini extracted (skills, tools, languages, credible target roles).
- **Start application → Generate** (French or English): tailored cover letter, application email and concrete CV suggestions for this offer.
- **PDF**: download the letter, ready for the site's application form.

## 5. Gmail with approval, GitHub & Vercel (1 min)

- **Save as Gmail draft**: show the draft in Gmail. Nothing has been sent.
- **Review and send**: the approval dialog. Nothing leaves without the checkbox, and the server re-checks the reviewed content.
- Show the GitHub repository (CI badge/Actions), `vercel.json` (cron) and the Vercel project (Cron Jobs tab).

## If something fails live

| Problem | Say / do |
|---|---|
| Gemini quota reached | Scores fall back to a labelled "Heuristic estimate"; quota resets daily |
| A job site changed its layout | Show another site; extraction is unit-tested and selectors are isolated in `extractors.js` |
| No network | Use local mode with sample data: everything except the external APIs works offline |
