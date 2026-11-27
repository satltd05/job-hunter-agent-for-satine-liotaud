import { fail, ok } from "@/lib/http";
import { runFranceTravailSync } from "@/lib/sync";

export const maxDuration = 300;

/** Manual "Run now" button on the Sync page. */
export async function POST() {
  try {
    return ok({ run: await runFranceTravailSync("manual") });
  } catch (err) {
    return fail(err);
  }
}
