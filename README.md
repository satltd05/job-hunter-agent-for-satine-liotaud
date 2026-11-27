# Job Hunter Agent for Satine Liotaud

A personal job-search assistant. It collects offers from five French job sources, scores each one from 1 to 10 against a CV with Gemini, and prepares tailored applications (cover letter, CV suggestions, Gmail draft). Nothing is sent without explicit approval.

Built for the *Entrepreneurial Methods – Automation* assignment (ESCE), and usable for a real job search afterwards.

| Assignment criterion | Where it lives |
|---|---|
| Browser extension | [`extension/`](extension/), a Manifest V3 Chrome extension for Welcome to the Jungle, Indeed, HelloWork and Meteojob |
| France Travail integration | [`src/lib/france-travail.ts`](src/lib/france-travail.ts): official *Offres d'emploi v2* API, OAuth2, automatic sync twice a day |
| Gemini AI | [`src/lib/gemini.ts`](src/lib/gemini.ts): CV analysis, 1–10 fit score with explanation and skills, cover letters, CV suggestions |
| Dashboard design | [`src/app/`](src/app/): dark glassmorphism dashboard with filters, scores, application pipeline and sync status |
| GitHub / Vercel deployment | [`vercel.json`](vercel.json) (cron), [`.github/workflows/ci.yml`](.github/workflows/ci.yml), [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) |

## How it works

```mermaid
flowchart LR
  subgraph Cloud["Vercel (runs without your computer)"]
    CRON["Vercel Cron<br/>07:00 & 16:00 Paris"] --> FT["France Travail API<br/>OAuth2 client credentials"]
    FT --> DB[(Supabase)]
    API["Next.js API routes"] --> DB
    DB --> SCORE["Scoring<br/>Gemini, or keyword heuristic"]
    SCORE --> DB
    API --> GEM["Gemini<br/>letters & CV tips"]
    API --> GMAIL["Gmail API<br/>drafts, approved sends"]
  end
  subgraph Browser["Your Chrome (needs Chrome open)"]
    SITES["WTTJ · Indeed · HelloWork · Meteojob<br/>pages you open yourself"] -- "you click Scan" --> EXT["Chrome extension<br/>reads the page"]
  end
  EXT -- "POST /api/ingest (token)" --> API
  UI["Dashboard"] <--> API
```

There are two collection pipelines, kept clearly apart in the dashboard:

- **Cloud, automatic:** France Travail is queried by Vercel Cron twice a day, whether or not your computer is on.
- **Browser, user-triggered:** the four commercial sites block automated servers. The extension only reads pages you have opened in your own session, when you click **Scan**. It never solves CAPTCHAs, never clicks or navigates for you, and stops if a site shows a security check.

Offers from both pipelines land in the same database. They are scored against your CV in batches of five per Gemini request, which suits the free tier. If Gemini is missing or out of quota, a deterministic keyword heuristic is used and labelled **Heuristic estimate**.

## Run it locally (no account needed)

```bash
npm install
npm run dev          # http://localhost:3000
```

With no environment variables at all, everything that doesn't need an external account works:

1. **Settings → Sample data → Load sample data**: 12 fictional offers, always marked "Sample data".
2. **My CV**: upload a PDF or .docx. The profile is extracted with the keyword heuristic.
3. Offers get scored, and you can open one, generate a template letter and download the PDF.
4. Load the Chrome extension ([`extension/README.md`](extension/README.md)). It connects to `http://localhost:3000` with the token `local-dev`.

Data is stored in `.data/db.json` (git-ignored). To turn on the real integrations, copy `.env.example` to `.env.local` and fill in the keys you have.

## Configuration

| Variable | Needed for | Without it |
|---|---|---|
| `APP_PASSWORD` | Signing in to the dashboard | Open locally; **a deployed dashboard stays locked** |
| `CRON_SECRET` | Vercel Cron calling `/api/cron/france-travail` | Cron refused on Vercel |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Persistent storage | Local JSON file (temporary `/tmp` on Vercel) |
| `FRANCE_TRAVAIL_CLIENT_ID`, `FRANCE_TRAVAIL_CLIENT_SECRET` | France Travail sync | Sync shows "not configured" |
| `GEMINI_API_KEY` | AI scoring, CV parsing, letters | Keyword heuristic and templates (labelled) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Gmail drafts and sending | Download the letter PDF and apply on the site |
| `INGEST_TOKEN` *(optional)* | Extension authentication | Derived from the secret, shown in Settings |
| `OWNER_NAME` *(optional)* | Branding | "Satine Liotaud" |

Full setup, step by step: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Feature status

Tested on 27 Nov 2026. Details and how to re-run everything: **[docs/TESTING.md](docs/TESTING.md)**.

| Feature | Status |
|---|---|
| Dashboard, filters, pipeline, sync page, settings | ✅ Works with no credentials (production build, checked on desktop and mobile) |
| Sample data (clearly labelled, cannot be emailed) | ✅ Works |
| CV upload: PDF and Word (.docx) | ✅ Works; Gemini profile extraction needs `GEMINI_API_KEY` |
| Fit score 1–10 with explanation, matching and missing skills | ✅ Heuristic works offline · 🔑 Gemini scoring needs a key (logic unit-tested with a mocked API) |
| Cover letter (FR/EN), CV suggestions, letter PDF | ✅ Template works offline · 🔑 Gemini version needs a key |
| Chrome extension extraction | ✅ Verified on the live HelloWork, Meteojob and Indeed sites (lists and offer pages) · ⚠️ Welcome to the Jungle needs your logged-in session, so it was verified on recorded page structures only |
| Extension → dashboard (`/api/ingest`) | ✅ Works (tested with the extension's exact payload) |
| France Travail API + twice-daily cron | 🔑 Needs credentials and a Vercel deployment (client tested against the documented API with mocks) |
| Gmail drafts + approval-gated sending | 🔑 Needs a Google OAuth client (approval guard unit-tested; not sent live) |
| Supabase storage | 🔑 Needs a Supabase project (schema and mappings checked; run a smoke test after setup) |
| Password protection, locked deployment, cron and extension secrets | ✅ Tested |

✅ verified here · 🔑 needs your credentials or an external service · ⚠️ partially verifiable

## Project layout

```
src/app/(dashboard)/   pages: overview, jobs, job detail, applications, CV, sync, settings
src/app/api/           route handlers (ingest, cron, CV, scoring, applications, Gmail, settings…)
src/lib/               integrations (france-travail, gemini, gmail), scoring, storage (Supabase / file)
src/proxy.ts           password protection (Next.js 16 proxy)
extension/             Chrome extension (Manifest V3, no build step)
supabase/schema.sql    database schema (row-level security on, no public access)
tests/                 vitest unit tests (60)
docs/                  deployment, testing, demo script
```

## Commands

```bash
npm run dev        # development server
npm run check      # type-check + lint + unit tests
npm run build      # production build
npm run icons      # regenerate the extension icons
```

## Responsible use

- The extension reads only pages you open yourself, at human pace, and only when you click Scan. Automated collection can still go against a site's terms of use, so keep usage personal and moderate.
- Your CV, applications and Gmail tokens stay in your own database. Supabase tables have row-level security with no public policy, so only the server's secret key can read them.
- Cover letters are drafts to review. Gemini is told never to invent experience, but always proofread before sending.
