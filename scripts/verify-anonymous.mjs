import { chromium } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import assert from "node:assert/strict";
const base = process.env.BASE_URL || "http://localhost:3101";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const a = await browser.newContext(); const b = await browser.newContext();
  const page = await a.newPage(); const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  for (const route of ["/", "/jobs", "/cv", "/applications", "/settings", "/sync"]) {
    assert.equal((await page.goto(base + route, { waitUntil: "networkidle" })).status(), 200);
  }
  assert.equal((await a.cookies()).find(c => c.name === "jh_guest")?.httpOnly, true);
  const jobs = (await (await a.request.get(base + "/api/jobs")).json()).jobs;
  assert.ok(jobs.length > 0);
  const job = jobs[0];
  const prefs = { keywords: ["anonymous verification"], locationLabel: "Lyon", departements: "69", contractTypes: [], publishedSinceDays: 3, maxResultsPerKeyword: 5 };
  assert.equal((await a.request.put(base + "/api/settings", { data: prefs })).status(), 200);
  assert.deepEqual((await (await a.request.get(base + "/api/settings")).json()).prefs.keywords, prefs.keywords);
  assert.notDeepEqual((await (await b.request.get(base + "/api/settings")).json()).prefs.keywords, prefs.keywords);
  const pdf = await PDFDocument.create(); const sheet = pdf.addPage(); const font = await pdf.embedFont(StandardFonts.Helvetica);
  sheet.drawText("TEST FIXTURE - Anonymous Verification\nCamille Test\nMarketing assistant - Paris\nSkills: SEO, digital marketing, Excel, Google Ads, business development.\nEducation: Business school student.\nExperience: Marketing internship, campaign analysis, social media.\nLanguages: French native, English fluent.", { x: 40, y: 760, font, size: 12, lineHeight: 20 });
  const upload = await a.request.post(base + "/api/cv", { multipart: { file: { name: "verification-fixture.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) } }, timeout: 120000 });
  const cv = await upload.json(); assert.equal(upload.status(), 200, JSON.stringify(cv));
  console.log("PASS anonymous CV upload; extraction method:", cv.cv.method);
  assert.equal((await (await b.request.get(base + "/api/cv")).json()).cv, null);
  const scored = await a.request.post(base + `/api/jobs/${job.id}/score`, { timeout: 120000 });
  const score = await scored.json(); assert.equal(scored.status(), 200, JSON.stringify(score));
  assert.ok(score.job.score >= 1); console.log("PASS anonymous scoring; method:", score.job.scoreMethod);
  const started = await a.request.post(base + "/api/applications", { data: { jobId: job.id } });
  const app = (await started.json()).application; assert.ok(app?.id);
  const generated = await a.request.post(base + `/api/applications/${app.id}/generate`, { data: { language: "fr" }, timeout: 180000 });
  const letter = await generated.json(); assert.equal(generated.status(), 200, JSON.stringify(letter));
  assert.ok(letter.application.coverLetter?.length > 100); console.log("PASS anonymous letter generation; method:", letter.application.letterMethod);
  const download = await a.request.get(base + `/api/applications/${app.id}/letter`);
  assert.equal(download.status(), 200); assert.ok((await download.body()).subarray(0, 4).equals(Buffer.from("%PDF")));
  assert.equal((await b.request.get(base + `/api/applications/${app.id}/letter`)).status(), 404);
  assert.deepEqual((await (await b.request.get(base + "/api/applications")).json()).applications, []);
  assert.equal((await a.request.patch(base + `/api/applications/${app.id}`, { data: { status: "applied", notes: "Private verification note" } })).status(), 200);
  assert.equal((await a.request.put(base + "/api/settings", { headers: { origin: "https://attacker.invalid", "sec-fetch-site": "cross-site" }, data: prefs })).status(), 403);
  await page.goto(base + "/cv", { waitUntil: "networkidle" });
  assert.ok(await page.getByText("Replace your CV", { exact: true }).count());
  await page.goto(base + "/jobs/" + job.id, { waitUntil: "networkidle" });
  assert.ok(await page.getByRole("button", { name: "Regenerate", exact: true }).count());
  assert.deepEqual(errors, []);
  console.log("PASS PDF download, application edits, independent preferences, CV and letter isolation across two anonymous sessions; six sections and UI controls accessible");
  await a.close(); await b.close();
} finally { await browser.close(); }
