import { withWorkspace } from "@/lib/workspace";
import { getReadRepo } from "@/lib/public-repo";
import { ownerGuard } from "@/lib/viewer";
import { connection } from "next/server";
import { getRepo } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/http";
import { getSearchPrefs, SEARCH_PREFS_KEY, searchPrefsSchema } from "@/lib/settings";

async function handleGET() {
  await connection();
  try {
    return ok({ prefs: await getSearchPrefs((await getReadRepo())) });
  } catch (err) {
    return fail(err);
  }
}

async function handlePUT(req: Request) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  try {
    const prefs = await readJson(req, searchPrefsSchema);
    await getRepo().setSetting(SEARCH_PREFS_KEY, prefs);
    return ok({ prefs });
  } catch (err) {
    return fail(err);
  }
}

export async function GET() { return withWorkspace(() => handleGET()); }

export async function PUT(req: Request) { return withWorkspace(() => handlePUT(req)); }
