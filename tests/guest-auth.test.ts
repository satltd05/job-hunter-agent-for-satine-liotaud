import { afterEach, expect, it, vi } from "vitest";
import { createGuestToken, verifyGuestToken } from "@/lib/guest-auth";
afterEach(() => vi.unstubAllEnvs());
it("signs distinct anonymous identities and rejects tampering", async () => {
  vi.stubEnv("SESSION_SECRET", "guest-test-secret");
  const a = await createGuestToken(); const b = await createGuestToken();
  expect(await verifyGuestToken(a)).not.toBe(await verifyGuestToken(b));
  expect(await verifyGuestToken(a + ".extra")).toBeNull();
  expect(await verifyGuestToken(a.replace(/^./, "z"))).toBeNull();
  expect(await verifyGuestToken(undefined)).toBeNull();
});
