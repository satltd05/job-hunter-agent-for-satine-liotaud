# Job Hunter Agent – Chrome extension

A Manifest V3 extension that reads job offers from pages **you** open on:

- Welcome to the Jungle (sign in first: its search results need your session)
- Indeed (fr.indeed.com)
- HelloWork
- Meteojob

and sends them to your Job Hunter dashboard.

## Install (2 minutes)

1. Open `chrome://extensions` in Chrome (or Edge: `edge://extensions`).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension` folder.
4. Pin the extension (puzzle icon → pin **Job Hunter Agent – Scanner**).
5. Click the icon → **Connection**:
   - **Dashboard URL**: `http://localhost:3000` locally, or your `https://….vercel.app`
   - **Extension token**: copy it from the dashboard, **Settings → Chrome extension** (locally without a password: `local-dev`)
   - **Save**, then **Test connection**.

## Use

| Button | What it does |
|---|---|
| **Scan this page** | Reads the current tab: a results page (every card) or a single offer (full description) |
| **Scan all open job tabs** | Same thing for every open tab from the four sites |
| **Send to dashboard** | Sends the previewed offers; they are scored automatically |
| **Open on the 4 sites** | Opens your saved search (keywords and city from Settings) on the four sites |
| Reminders | Optional notification at 09:00 and 17:00. Clicking it opens your searches, and you still press Scan |

Tip: scanning an **offer page** after a results page brings in the full description, which makes the Gemini score more accurate.

## What it does not do

- It never runs by itself: every scan starts with a click in the popup.
- It never clicks, scrolls, logs in or navigates on the job sites, and never solves or bypasses CAPTCHAs. If a site shows a security check, it stops and asks you to complete it yourself.
- It only talks to the dashboard URL you configure, using your token.

## Files

| File | Role |
|---|---|
| `manifest.json` | Permissions: `activeTab`, `scripting`, `storage`, `alarms`, `notifications` + the four job sites and the dashboard |
| `extractors.js` | Extraction logic: JSON-LD JobPosting first, then site-specific card layouts (unit-tested in `tests/extractors.test.ts`) |
| `popup.html/.css/.js` | The popup |
| `common.js` | Settings storage, dashboard API calls, saved-search URLs |
| `background.js` | Twice-daily reminders only |

Job sites change their layouts from time to time. If a site stops returning offers, update the selectors in `extractors.js` and run `npm test`.
