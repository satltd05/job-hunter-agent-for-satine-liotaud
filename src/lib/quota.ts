import "server-only";
import { createClient } from "@supabase/supabase-js";
import { config, features } from "./config";

const local = new Map<string, { count: number; until: number }>();
/** Atomic across Vercel instances; failure denies access rather than removing the limit. */
export async function consumeQuota(key: string, limit: number, seconds: number): Promise<boolean> {
  if (features.supabase) {
    const db = createClient(config.supabase.url!, config.supabase.serviceRoleKey!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db.rpc("consume_quota", { bucket: key, max_uses: limit, window_seconds: seconds });
    return !error && data === true;
  }
  if (config.isDeployed) return false;
  const now = Date.now();
  const entry = local.get(key);
  if (!entry || entry.until <= now) { local.set(key, { count: 1, until: now + seconds * 1000 }); return true; }
  if (entry.count >= limit) return false;
  entry.count++;
  return true;
}
