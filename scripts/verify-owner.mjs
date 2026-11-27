import { chromium } from "@playwright/test";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd(), true);
const base = process.env.BASE_URL || "http://localhost:3100";
const key = process.env.OWNER_KEY || process.env.APP_PASSWORD;
assert.ok(key, "Owner key must be configured locally");
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const owner = await browser.newContext();
  const response = await owner.request.post(base + "/api/owner/unlock", {
    headers: { origin: base }, data: { key },
  });
  assert.equal(response.status(), 200, "Owner unlock");
  const cookie = (await owner.cookies()).find(c => c.name === "jh_session");
  assert.ok(cookie?.httpOnly && cookie.secure, "Protected owner cookie");
  const page = await owner.newPage();
  await page.goto(base + "/settings", { waitUntil: "networkidle" });
  await page.getByLabel("Extension token").waitFor();
  assert.equal(await page.getByRole("button", { name: "Sign out" }).count(), 1);
  const prefs = await owner.request.get(base + "/api/settings");
  assert.equal(prefs.status(), 200);
  assert.ok((await prefs.json()).prefs.keywords.length > 0);
  const hostile = await owner.request.put(base + "/api/settings", {
    headers: { origin: "https://untrusted.example", "sec-fetch-site": "cross-site" }, data: {},
  });
  assert.equal(hostile.status(), 403, "Owner cross-origin actions refused");
  const visitor = await browser.newContext();
  const publicSettings = await visitor.request.get(base + "/settings");
  assert.ok(!(await publicSettings.text()).includes('aria-label="Extension token"'));
  const invalid = await visitor.request.post(base + "/api/owner/unlock", { headers: { origin: base }, data: { key: "invalid-test-key" } });
  assert.equal(invalid.status(), 401);
  assert.equal((await visitor.request.get(base + "/api/owner/unlock")).status(), 405);
  assert.equal((await owner.request.post(base + "/api/owner/leave")).status(), 200);
  assert.equal((await (await owner.request.get(base + "/api/cv")).json()).cv, null);
  await visitor.close(); await owner.close();
  console.log("PASS owner unlock, signed private cookie, private controls, cross-origin protection, browser isolation and logout; no personal data modified");
} finally { await browser.close(); }
