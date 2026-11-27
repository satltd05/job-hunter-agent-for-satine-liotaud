import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

const base = process.env.BASE_URL || "http://localhost:3100";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  // New context: no cookies, credentials, localStorage or deployment bypass.
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  for (const [path, title] of [["/", "Overview"], ["/jobs", "Jobs"], ["/applications", "Applications"], ["/cv", "My CV"], ["/sync", "Sync status"], ["/settings", "Settings"]]) {
    const response = await page.goto(base + path, { waitUntil: "networkidle" });
    assert.equal(response.status(), 200, path);
    assert.equal(new URL(page.url()).pathname, path);
    await page.getByRole("navigation", { name: "Main" }).waitFor();
    assert.equal(await page.getByRole("navigation", { name: "Main" }).getByRole("link").count(), 6);
    assert.ok(await page.locator("main").innerText(), title);
    assert.equal(await page.getByText("Extension token", { exact: true }).count(), 0);
    assert.ok(!(await page.content()).includes("NEXT_HTTP_ERROR_FALLBACK;500"));
    console.log(`PASS ${path}: HTTP 200, six navigation links, no login redirect`);
  }
  const api = context.request;
  const jobs = await (await api.get(base + "/api/jobs")).json();
  assert.ok(jobs.jobs.length > 0, "Real offers must be available");
  assert.ok(jobs.jobs.every(j => !j.isSample && j.score === null && j.status === "new" && !j.scoreExplanation && !j.contactEmail));
  const job = jobs.jobs[0];
  await page.goto(base + "/jobs/" + job.id, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: job.title, exact: true }).waitFor();
  if (job.url) assert.equal(await page.getByRole("link", { name: "Open original offer" }).getAttribute("href"), job.url);
  assert.deepEqual(await (await api.get(base + "/api/cv")).json(), { cv: null });
  assert.deepEqual(await (await api.get(base + "/api/applications")).json(), { applications: [] });
  const status = await (await api.get(base + "/api/status")).json();
  assert.equal(status.gmail.email, null);
  for (const [method, path] of [["POST", "/api/cv"], ["PUT", "/api/settings"], ["POST", "/api/scoring/run"], ["POST", "/api/sync/france-travail"], ["POST", "/api/applications"], ["PATCH", `/api/jobs/${job.id}`], ["GET", "/api/gmail/connect"], ["GET", `/api/applications/${job.id}/letter`]]) {
    assert.equal((await api.fetch(base + path, { method })).status(), 403, path);
  }
  for (const path of ["/api/ingest/config", "/api/cron/france-travail"]) assert.equal((await api.get(base + path)).status(), 401, path);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/jobs", { waitUntil: "networkidle" });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), "Mobile overflow");
  assert.deepEqual(errors, [], "Browser errors");
  console.log(`PASS ${jobs.jobs.length} real offers, offer detail, private data, protected actions, mobile layout, no browser errors`);
  await context.close();
} finally { await browser.close(); }
