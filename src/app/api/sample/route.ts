import { ownerGuard } from "@/lib/viewer";
import { after } from "next/server";
import { getRepo } from "@/lib/db";
import { fail, ok } from "@/lib/http";
import { buildSampleJobs } from "@/lib/sample-data";
import { scorePending } from "@/lib/scoring";

export const maxDuration = 120;

/** Load the clearly-labelled fictional demo listings. */
export async function POST() {
  const denied = await ownerGuard();
  if (denied) return denied;
  try {
    const repo = getRepo();
    const res = await repo.upsertJobs(buildSampleJobs());
    if (await repo.getActiveCv()) {
      after(() => scorePending({ limit: 20, timeBudgetMs: 100_000 }).catch((e) => console.error("sample scoring", e)));
    }
    return ok(res);
  } catch (err) {
    return fail(err);
  }
}

/** Remove every sample listing (and applications attached to them). */
export async function DELETE() {
  const denied = await ownerGuard();
  if (denied) return denied;
  try {
    return ok({ deleted: await getRepo().deleteSampleData() });
  } catch (err) {
    return fail(err);
  }
}
