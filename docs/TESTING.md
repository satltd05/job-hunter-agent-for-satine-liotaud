# Anonymous functional access ? 27 November 2026

The existing app now supports anonymous CV upload, actual Gemini extraction and scoring, actual Gemini letter generation, PDF download, application editing and personal preferences. Verified with two isolated browser contexts: the second cannot see the first CV, preferences or applications, and cannot download its letter. All six sections and existing controls render without owner unlock. Signed identities, private Supabase rows with RLS, optimistic concurrency, 24-hour expiry and atomic per-visitor/global AI quotas protect other users. Test fixture CV data is confined to the test session. Run `node scripts/verify-anonymous.mjs` against the chosen BASE_URL.

The reports below describe earlier deployment checks and their historical access policy.

# Verification of public production access ? 27 November 2026

Production: https://job-hunter-agent-for-satine-liotaud.vercel.app
Deployed application commit: 0d05c1afeb852ca96d775784ab47adcc2d1a6bd2
Vercel deployment: dpl_C6wixXUGR6Tpy1ZbaVGdkwJ2fzVP (READY)

- TypeScript, ESLint, 74 unit/integration tests, and production build passed.
- Fresh Edge context with no cookies, account or protection bypass: all six sections returned HTTP 200 without a login redirect.
- 30 real offers returned; a real offer detail and original source link verified.
- Public CV and application API responses contain no owner data; matching, shortlist, contact email and upstream error details are removed.
- Public writes, AI, upload, sync, Gmail and letter access refused; machine endpoints require bearer authentication.
- Owner unlock, signed httpOnly secure cookie, private extension controls, cross-origin rejection, separate visitor context and logout verified on production. No personal records changed.
- Mobile viewport passed; no browser JavaScript errors; desktop visual inspection passed.
- Supabase RLS is enabled on all application tables and the new quota table; quota migration applied without changing existing offers.
- Two active Vercel cron definitions verified: 06:00 and 15:00 UTC. Authenticated pipeline invocation confirmed France Travail authorization error and explicit Apify skip; duplicate slot invocation skipped atomically.
- Vercel runtime error query for this deployment returned no errors during verification.
- Configured secret values and private file paths were checked before publishing; none included in the commit.

Blocked external features: France Travail rejects credentials; Apify token is validated and configured, but source authorization is required; Gmail OAuth is not configured. No CV is currently uploaded, so personal matching requires the owner's CV. Apify account and actor pricing were checked live without starting a collection. Apify fixtures are tests only; no live Apify results are claimed. No paid subscription was created.

Reproduce public checks: BASE_URL=<production-origin> node scripts/verify-public.mjs
Reproduce private checks: BASE_URL=<production-origin> node scripts/verify-owner.mjs (reads the existing local owner key; never prints it).

---

Previous verification notes (historical, before public access changes):

# Test report

Last run: **27 November 2026**, on Windows 11 with Node 24 and Next.js 16.4.6.

## Summary

| Area | Result | How it was tested | Needs credentials / external service? |
|---|---|---|---|
| Type-check, lint | ✅ Pass | `npm run typecheck`, `npm run lint` | No |
| Unit tests | ✅ 64 / 64 pass | `npm test` (vitest), see below | No (external APIs mocked) |
| Production build | ✅ Pass | `npm run build`: every page partially prerendered, APIs dynamic | No |
| Dashboard pages | ✅ Works | Production server, checked in a browser at 1440 px and 390 px | No |
| Sample data load / remove | ✅ Works | API end-to-end | No |
| CV upload PDF + DOCX, unsupported file rejected | ✅ Works | API end-to-end with a fictional CV | No (Gemini optional) |
| Heuristic scoring + background scoring after upload | ✅ Works | API end-to-end | No |
| Application: start, generate (template), edit, PDF | ✅ Works | API end-to-end + browser clicks | No (Gemini optional) |
| Extension ingest endpoint (valid / invalid token, CORS, UTF-8) | ✅ Works | API end-to-end with the extension's exact payload | No |
| Extension extractors on **live** sites | ✅ HelloWork 30/30, Meteojob 20/20, Indeed 16/16 offers with company and location; offer pages give the full description | Real `extractors.js` injected into the public pages | Internet access |
| Extension on Welcome to the Jungle | ⚠️ Fixtures only | WTTJ requires a logged-in session to show results | Your WTTJ account |
| Extension popup UI (buttons, settings) | ⚠️ Manual | Load unpacked in Chrome; extraction and ingest underneath are tested | Chrome |
| Public browsing, private owner workspace, cron secret | ✅ Works | Security unit tests and a fresh browser context; missing owner credentials fail closed | No |
| France Travail API | ❌ Blocked externally | Real credentials sent to the official token endpoint from a local machine and from production: France Travail answers `invalid_client` / "Client authentication failed" (credential format checked: `PAR_` ID, 64-character secret, no stray characters). The client logic is unit-tested with simulated responses only | Authorization of the application by France Travail |
| Vercel Cron | ✅ Registered and callable | `vercel crons ls` lists both jobs (06:00 and 15:00 UTC). On production a wrong secret gets 401; the real secret runs the job and the run is stored in Supabase (it then stops at the France Travail authorization) | — |
| Gemini scoring, CV parsing, letters | ✅ Real API | With the real key, on an identical build (fictional test CV): profile extracted; 10 real HelloWork offers scored 2–9/10 with explanations; 256-word French letter + 4 CV suggestions in 21 s with `gemini-3.6-flash`. Production is configured with the same key and scores the offers once the owner's CV is uploaded | — |
| Gmail drafts / sending | 🔑 Not run live | MIME building, attachments and the whole approval guard unit-tested with a mocked Gmail client | Google OAuth client |
| Supabase storage | ✅ Real service | Schema created in the free project; a setting saved through the production site was read back directly from Supabase; 30 real offers and the run history are stored; the public key cannot read or insert (row-level security, no policy) | — |
| Production deployment | ✅ Real service | https://job-hunter-agent-for-satine-liotaud.vercel.app: anonymous → redirect to sign-in, API 401 without a session, sign-in works, status reports Supabase + Gemini + cron secret | — |
| Browser offers in production | ✅ Real data | 30 real HelloWork offers (6 full descriptions) sent to production with the extension's exact payload and token; the old `local-dev` token is refused (401) | — |

✅ verified · ⚠️ partially verifiable · ❌ blocked by an external service · 🔑 not configured (needs credentials)

## Unit tests (`npm test`)

| File | What it covers |
|---|---|
| `tests/extractors.test.ts` | Site detection; Indeed list + right pane + offer page; HelloWork cards and aria-labels; Meteojob cards; WTTJ list; JSON-LD offer pages; security-check pages are ignored; unsupported sites; French/English relative dates |
| `tests/heuristic.test.ts` | Skill detection (accents, word boundaries), CV profile, junior vs senior ranking, scores always 1–10, templates, contact lines never used as a headline |
| `tests/france-travail.test.ts` | OAuth token request and cache, search parameters, offer mapping, 206/204 handling, de-duplication, per-keyword errors |
| `tests/mime-auth-ingest.test.ts` | RFC 2047 subjects, multipart attachments, header-injection guard, session tokens (tampering, expiry), extension token (fails closed when deployed without a secret), same-origin redirect after login, ingest validation |
| `tests/file-repo.test.ts` | Insert/merge without data loss, re-scoring when a description gets richer, applications, sync runs, settings, CV kept single, sample data flagged and removable |
| `tests/gemini.test.ts` | Structured-output request, prompt-injection guard in the system prompt, score clamping, missing results, quota errors, invalid JSON, writing-model fallback |
| `tests/scoring-applications.test.ts` | Scoring without a CV, heuristic mode, batches of 5 with a clean stop on quota, fallback per batch; sending refused without approval, after content changes, or for sample data; sent once with the PDF letter and CV attached; PDF rendering with unsupported characters |

## Bugs found and fixed during testing

- **Real-site layouts:** HelloWork titles included the company name, and Meteojob merged location, contract and salary into one field. The fix uses the browser's layout-aware `innerText`, plus HelloWork's `title` attribute. Re-checked on the live sites.
- **Headline detection:** the keyword heuristic picked a contact line ("Paris – email…") as the CV headline, which leaked into template letters. Fixed, with a regression test added.
- **Mobile layout:** truncated text widened single-column grids beyond the screen. Fixed with explicit `minmax(0,1fr)` tracks.
- **Gemini reliability (found live):** `gemini-3.8-flash` answered 503 "high demand" on the free tier, and one call hung for minutes. Every Gemini call now has a deadline, temporary overloads are retried once, and letters use `gemini-3.6-flash` (falls back to `gemini-3.5-flash-lite`).
- **Misleading status:** the overview showed "last cloud sync" even when that run had failed. It now shows the last *successful* sync, or that France Travail isn't connected.

## Re-running the end-to-end checks

```bash
npm run build
LOCAL_DB_PATH=./.data/e2e.json npx next start -p 3100
# then, in another terminal:
curl -X POST localhost:3100/api/sample                                   # load sample data
curl -F "file=@my-cv.pdf;type=application/pdf" localhost:3100/api/cv     # upload a CV
curl localhost:3100/api/jobs                                             # scores appear
curl -X POST localhost:3100/api/ingest -H "Authorization: Bearer local-dev" \
     -H "Content-Type: application/json" \
     -d '{"source":"indeed","listings":[{"externalId":"abc","title":"Business Developer"}]}'
```
