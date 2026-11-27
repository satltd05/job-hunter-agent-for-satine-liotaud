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

## Public access and privacy

The original six-section app is usable without an account. Each visitor receives a signed, anonymous 24-hour workspace for their CV, Gemini scores, cover letters, PDF downloads, applications and preferences. Real listings are copied into that workspace without owner data. Gemini is capped at 14 calls per visitor and 80 globally per 24 hours; expired workspaces are purged. Gmail and shared cloud collectors remain restricted.

Run `supabase/quotas.sql` once to install atomic quotas (already applied to the linked project). The twice-daily collection route preserves France Travail and also prepares Indeed through Apify; see [docs/APIFY.md](docs/APIFY.md).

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
| `OWNER_KEY` (or existing `APP_PASSWORD`) | Private owner actions in Settings | Public browsing remains open; owner actions unavailable |
| `CRON_SECRET` | Vercel Cron calling `/api/cron/collect` | Cron refused on Vercel |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Persistent storage | Local JSON file (temporary `/tmp` on Vercel) |
| `FRANCE_TRAVAIL_CLIENT_ID`, `FRANCE_TRAVAIL_CLIENT_SECRET` | France Travail sync | Sync shows "not configured" |
| `GEMINI_API_KEY` | AI scoring, CV parsing, letters | Keyword heuristic and templates (labelled) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Gmail drafts and sending | Download the letter PDF and apply on the site |
| `INGEST_TOKEN` *(optional)* | Extension authentication | Derived from the secret, shown in Settings |
| `OWNER_NAME` *(optional)* | Branding | "Satine Liotaud" |

Full setup, step by step: **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Live deployment

- **Application:** https://job-hunter-agent-for-satine-liotaud.vercel.app (public access, six sections)
- **Source code:** https://github.com/satltd05/job-hunter-agent-for-satine-liotaud

## Feature status (27 Nov 2026)

Every row says how it was verified. Details: **[docs/TESTING.md](docs/TESTING.md)**.

**Working, verified with the real services**

| Feature | Evidence |
|---|---|
| Public deployment on Vercel, private owner workspace | Six pages open without login; private API actions return 403; owner access uses a signed cookie |
| Supabase database | Data written through the live site was read back from Supabase; row-level security blocks the public key |
| Chrome extension extraction | The extractor returned every offer on the live HelloWork (30), Meteojob (20) and Indeed (16) result pages, and full descriptions on offer pages |
| Browser offers in production | **30 real HelloWork offers** (6 with full descriptions) stored in production through the extension's ingest endpoint and token. No sample data in production |
| Gemini (real API) | CV profile extraction, 1–10 scoring of the real HelloWork offers with explanations and skills, and a 256-word French cover letter with CV suggestions. Verified on an identical build with a fictional test CV; production scores the offers once the owner's CV is uploaded |
| Cover letter PDF download | Generated and downloaded (`application/pdf`) |
| Twice-daily schedule (Vercel Cron) | Two jobs registered (06:00 and 15:00 UTC). The endpoint refuses a wrong secret, runs with the right one, and records the run in Supabase |
| GitHub CI | GitHub Actions runs type-check, lint, 64 unit tests and the build on every push |

**Implemented, but blocked or not configured (external)**

| Feature | Status |
|---|---|
| France Travail *Offres d'emploi v2* API | Code, OAuth2 flow and schedule are deployed with credentials, but France Travail's server rejects them (`invalid_client`: the application isn't authorized yet). The dashboard shows "Awaiting authorization"; the scheduled runs keep trying and will collect offers once access is granted |
| Gmail drafts and approval-gated sending | Not configured (no Google OAuth client). Letters are downloaded as PDF instead |
| Welcome to the Jungle extraction | Requires the owner's logged-in WTTJ session; verified on recorded page structures only |

**Tested with simulated responses only (unit tests, no live call)**

| Feature | What is covered |
|---|---|
| France Travail client | Token request, search parameters, 200/206/204 handling, offer mapping, errors |
| Gmail | Message building, attachments, and the approval guard (refuses without approval, after edits, or for sample data) |

## Project layout

```
src/app/(dashboard)/   pages: overview, jobs, job detail, applications, CV, sync, settings
src/app/api/           route handlers (ingest, cron, CV, scoring, applications, Gmail, settings…)
src/lib/               integrations (france-travail, gemini, gmail), scoring, storage (Supabase / file)
src/proxy.ts           public browsing and private API protection
extension/             Chrome extension (Manifest V3, no build step)
supabase/schema.sql    database schema (row-level security on, no public access)
tests/                 vitest unit tests (64)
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
