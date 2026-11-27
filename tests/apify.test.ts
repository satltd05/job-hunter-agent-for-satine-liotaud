import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PREFS } from "@/lib/settings";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
async function setup() {
  vi.resetModules();
  vi.stubEnv("APIFY_API_TOKEN", "isolated-test-token");
  vi.stubEnv("APIFY_ENABLED", "true");
  vi.stubEnv("APIFY_INDEED_AUTHORIZED", "true");
  return import("@/lib/apify");
}
const offer = { positionName: "Marketing assistant", jobKey: "abc", url: "https://fr.indeed.com/viewjob?jk=abc", company: "Test fixture", location: "Paris", description: "Fixture only", jobType: ["CDI"] };
function responses(paid = false) {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ data: { plan: { tier: paid ? "PAID" : "FREE", monthlyBasePriceUsd: paid ? 29 : 0, monthlyUsageCreditsUsd: 5 }, isPaying: paid } }))
    .mockResolvedValueOnce(Response.json({ data: { totalUsageCreditsUsdAfterVolumeDiscount: 0 } }))
    .mockResolvedValueOnce(Response.json({ data: { pricingInfos: [{ startedAt: "2020-01-01", pricingModel: "PAY_PER_EVENT" }] } }))
    .mockResolvedValueOnce(Response.json({ data: { id: "run", status: "SUCCEEDED", defaultDatasetId: "dataset" } }))
    .mockResolvedValueOnce(Response.json([offer, { error: "No result" }]));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
describe("Apify collector", () => {
  it("requires a token, source permission and explicit enablement", async () => {
    vi.stubEnv("APIFY_API_TOKEN", ""); vi.resetModules();
    const a = await import("@/lib/apify");
    expect(a.apifyBlockedReason()).toMatch(/TOKEN missing/);
    await expect(a.fetchApifyOffers(DEFAULT_PREFS)).rejects.toThrow(/TOKEN missing/);
  });
  it("normalizes real-source fields and rejects malformed/error records", async () => {
    const a = await setup();
    const result = a.normalizeApifyItems([offer, null, { ...offer, url: "https://indeed.com.attacker.test/viewjob?jk=abc" }, { error: "blocked" }]);
    expect(result.rejected).toBe(3);
    expect(result.jobs).toHaveLength(1);
    expect(result.jobs[0]).toMatchObject({ source: "indeed", collectionMode: "cloud_api", externalId: "abc", isSample: false, contractType: "CDI" });
  });
  it("uses bearer authentication and caps execution and spending", async () => {
    const a = await setup(); const fetch = responses();
    const result = await a.fetchApifyOffers(DEFAULT_PREFS);
    expect(result.jobs).toHaveLength(1);
    const [url, options] = fetch.mock.calls[3];
    expect(url).toContain("maxTotalChargeUsd=0.05");
    expect(url).toContain("maxItems=10");
    expect(url).not.toContain("isolated-test-token");
    expect(options.headers.Authorization).toBe("Bearer isolated-test-token");
    expect(JSON.parse(options.body)).toMatchObject({ country: "FR", location: "Paris", maxItemsPerSearch: 10 });
  });
  it("refuses a paid account before starting an actor", async () => {
    const a = await setup(); const fetch = responses(true);
    await expect(a.fetchApifyOffers(DEFAULT_PREFS)).rejects.toThrow(/free Apify account/);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it("does not leak a provider response or token on failure", async () => {
    const a = await setup();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("private response", { status: 401 })));
    await expect(a.fetchApifyOffers(DEFAULT_PREFS)).rejects.toThrow("Apify HTTP 401");
  });
});
