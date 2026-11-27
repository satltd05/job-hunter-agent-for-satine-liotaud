import { afterEach, describe, expect, it, vi } from "vitest";
import { createSessionToken, getIngestToken, safeEqual, verifyBearer, verifySessionToken } from "@/lib/auth";
import { toJobInputs, ingestSchema } from "@/lib/ingest";
import { buildMimeMessage, encodeHeader, isValidEmail, toBase64Url } from "@/lib/mime";
import { safeNextPath } from "@/lib/safe-redirect";

afterEach(() => vi.unstubAllEnvs());

describe("MIME builder", () => {
  it("encodes non-ASCII subjects (RFC 2047)", () => {
    expect(encodeHeader("Hello")).toBe("Hello");
    const enc = encodeHeader("Candidature – Chargé de marketing");
    expect(enc).toMatch(/^=\?UTF-8\?B\?.+\?=$/);
    expect(Buffer.from(enc.slice(10, -2), "base64").toString("utf8")).toBe("Candidature – Chargé de marketing");
  });

  it("builds a multipart message with attachments", () => {
    const raw = buildMimeMessage({
      to: "rh@example.com",
      subject: "Candidature",
      body: "Bonjour,\nVeuillez trouver…",
      attachments: [{ filename: "Lettre_de_motivation.pdf", mimeType: "application/pdf", contentBase64: Buffer.from("%PDF").toString("base64") }],
      boundary: "B",
    });
    expect(raw).toContain("To: rh@example.com\r\n");
    expect(raw).toContain('Content-Type: multipart/mixed; boundary="B"');
    expect(raw).toContain("--B\r\nContent-Type: text/plain");
    expect(raw).toContain('Content-Disposition: attachment; filename="Lettre_de_motivation.pdf"');
    expect(raw.trimEnd().endsWith("--B--")).toBe(true);
  });

  it("omits To when there is no recipient and prevents header injection", () => {
    expect(buildMimeMessage({ subject: "x", body: "y" })).not.toContain("To:");
    expect(buildMimeMessage({ to: "a@b.fr\r\nBcc: evil@x.com", subject: "x", body: "y" })).not.toMatch(/\r\nBcc:/);
  });

  it("produces base64url for the Gmail API", () => {
    expect(toBase64Url("a?b>c")).not.toMatch(/[+/=]/);
  });

  it("validates emails", () => {
    expect(isValidEmail("rh@acme.fr")).toBe(true);
    expect(isValidEmail("not an email")).toBe(false);
  });
});

describe("auth", () => {
  it("signs and verifies session tokens, rejecting tampering and expiry", async () => {
    vi.stubEnv("APP_PASSWORD", "demo-password");
    const t = await createSessionToken(Date.now());
    expect(await verifySessionToken(t)).toBe(true);
    expect(await verifySessionToken(t.replace(/.$/, (c) => (c === "A" ? "B" : "A")))).toBe(false);
    const old = await createSessionToken(Date.now() - 30 * 86_400_000);
    expect(await verifySessionToken(old)).toBe(false);
    expect(await verifySessionToken(undefined)).toBe(false);
  });

  it("derives a stable ingest token from the secret, or uses INGEST_TOKEN", async () => {
    vi.stubEnv("APP_PASSWORD", "demo-password");
    vi.stubEnv("INGEST_TOKEN", "");
    const a = await getIngestToken();
    expect(a).toMatch(/^jh_/);
    expect(await getIngestToken()).toBe(a);
    vi.stubEnv("INGEST_TOKEN", "explicit-token");
    expect(await getIngestToken()).toBe("explicit-token");
  });

  it("uses the local-dev token only locally when nothing is configured", async () => {
    vi.stubEnv("APP_PASSWORD", "");
    vi.stubEnv("SESSION_SECRET", "");
    vi.stubEnv("INGEST_TOKEN", "");
    vi.stubEnv("VERCEL", "");
    expect(await getIngestToken()).toBe("local-dev");
  });

  it("fails closed on a deployment without any secret", async () => {
    vi.stubEnv("APP_PASSWORD", "");
    vi.stubEnv("SESSION_SECRET", "");
    vi.stubEnv("INGEST_TOKEN", "");
    vi.stubEnv("VERCEL", "1");
    const token = await getIngestToken();
    expect(token).toBeNull();
    expect(await verifyBearer("Bearer local-dev", token)).toBe(false);
  });

  it("only allows same-origin paths after login", () => {
    expect(safeNextPath("/jobs?x=1#top")).toBe("/jobs?x=1#top");
    expect(safeNextPath("/\\evil.com")).toBe("/");
    expect(safeNextPath("//evil.com")).toBe("/");
    expect(safeNextPath("https://evil.com")).toBe("/");
    expect(safeNextPath("/%2F%2Fevil.com")).toBe("/%2F%2Fevil.com");
    expect(safeNextPath("/\tjobs")).toBe("/");
    // Dot segments that normalise into a protocol-relative URL
    expect(safeNextPath("/.//evil.com")).toBe("/");
    expect(safeNextPath("/a/..//evil.com")).toBe("/");
    expect(safeNextPath("/%2e//evil.com")).toBe("/");
    expect(safeNextPath("/jobs/../cv")).toBe("/cv");
    expect(safeNextPath(undefined)).toBe("/");
  });

  it("checks bearer headers in constant time", async () => {
    expect(await verifyBearer("Bearer abc", "abc")).toBe(true);
    expect(await verifyBearer("bearer abc", "abc")).toBe(true);
    expect(await verifyBearer("Bearer abd", "abc")).toBe(false);
    expect(await verifyBearer(null, "abc")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("extension ingest validation", () => {
  it("accepts valid listings and rejects incomplete ones", () => {
    const payload = ingestSchema.parse({
      source: "hellowork",
      pageType: "list",
      listings: [
        { externalId: "1", title: "Chef de projet", url: "https://www.hellowork.com/fr-fr/emplois/1.html", publishedAt: "2026-11-26T08:00:00Z" },
        { externalId: "", title: "No id" },
        { externalId: "3", title: "J" },
        { externalId: "4", title: "Bad url", url: "javascript:alert(1)", contactEmail: "nope" },
      ],
    });
    const { jobs, rejected } = toJobInputs(payload.source, payload.listings);
    expect(rejected).toBe(2);
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ source: "hellowork", collectionMode: "browser_extension", isSample: false });
    expect(jobs[1].url).toBeNull();
    expect(jobs[1].contactEmail).toBeNull();
  });

  it("rejects France Travail as a browser source", () => {
    expect(ingestSchema.safeParse({ source: "france_travail", listings: [] }).success).toBe(false);
  });
});
