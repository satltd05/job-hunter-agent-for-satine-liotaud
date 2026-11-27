import { ownerGuard } from "@/lib/viewer";
import { runApifySync } from "@/lib/apify-sync";
import { fail, ok } from "@/lib/http";
export const maxDuration = 300;
export async function POST(req: Request) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  try { return ok(await runApifySync("manual")); } catch (err) { return fail(err); }
}
