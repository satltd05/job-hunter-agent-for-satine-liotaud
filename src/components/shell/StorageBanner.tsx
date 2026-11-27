import { connection } from "next/server";
import { getRepo } from "@/lib/db";

/** Warns when data is stored somewhere temporary (Vercel without Supabase). */
export async function StorageBanner() {
  await connection();
  const repo = getRepo();
  if (repo.persistent) return null;
  return (
    <div role="status" className="mb-6 rounded-2xl border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">
      Data is stored in temporary server memory and can disappear at any time. Add SUPABASE_URL and
      SUPABASE_SERVICE_ROLE_KEY in Vercel to keep your jobs, CV and applications.
    </div>
  );
}
