# Test report

Last run: **27 November 2026**, on Windows 11 with Node 24 and Next.js 16.4.6.

## Summary

| Area | Result | How it was tested | Needs credentials / external service? |
|---|---|---|---|
| Type-check, lint | ✅ Pass | `npm run typecheck`, `npm run lint` | No |
| Unit tests | ✅ 62 / 62 pass | `npm test` (vitest), see below | No (external APIs mocked) |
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
| Password protection, locked deployment, cron secret | ✅ Works | 3 production servers (open / protected / simulated Vercel without password) | No |
| France Travail API | 🔑 Not run live | Client unit-tested against the documented API with mocked HTTP (token, 200/206/204, errors) | France Travail credentials |
| Vercel Cron | 🔑 Not run live | Endpoint authentication tested locally | Vercel deployment + `CRON_SECRET` |
| Gemini scoring, CV parsing, letters | 🔑 Not run live | Request shape, JSON-schema parsing, score clamping, quota handling and model fallback unit-tested with a mocked SDK | `GEMINI_API_KEY` |
| Gmail drafts / sending | 🔑 Not run live | MIME building, attachments and the whole approval guard unit-tested with a mocked Gmail client | Google OAuth client |
| Supabase storage | 🔑 Not run live | Same interface as the tested file storage; all 63 column mappings checked against `schema.sql` | Supabase project |

✅ verified · ⚠️ partially verifiable · 🔑 needs your credentials (see [DEPLOYMENT.md](DEPLOYMENT.md), step 8 for the smoke test)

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
