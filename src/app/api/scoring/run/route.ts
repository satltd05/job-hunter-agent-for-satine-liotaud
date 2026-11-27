import { withWorkspace } from "@/lib/workspace";
import { ownerGuard } from "@/lib/viewer";
import { z } from "zod";
import { getRepo } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/http";
import { scorePending } from "@/lib/scoring";

export const maxDuration = 300;

const schema = z.object({
  /** Re-score every job from scratch (e.g. after editing the CV). */
  rescoreAll: z.boolean().default(false),
  /** Replace heuristic scores with Gemini scores. */
  upgradeHeuristic: z.boolean().default(false),
  /** Use the keyword heuristic even if Gemini is configured (no quota used). */
  forceHeuristic: z.boolean().default(false),
  limit: z.number().int().min(1).max(200).default(40),
});

async function handlePOST(req: Request) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  try {
    const opts = await readJson(req, schema);
    if (opts.rescoreAll) await getRepo().clearAllScores();
    const summary = await scorePending({
      limit: opts.limit,
      timeBudgetMs: 240_000,
      includeHeuristic: opts.upgradeHeuristic,
      forceHeuristic: opts.forceHeuristic,
    });
    return ok(summary);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) { return withWorkspace(() => handlePOST(req)); }
