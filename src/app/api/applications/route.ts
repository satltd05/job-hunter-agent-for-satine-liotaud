import { withWorkspace } from "@/lib/workspace";
import { getReadRepo } from "@/lib/public-repo";
import { ownerGuard } from "@/lib/viewer";
import { connection } from "next/server";
import { z } from "zod";
import { ensureApplication } from "@/lib/applications";
import { fail, ok, readJson } from "@/lib/http";

async function handleGET() {
  await connection();
  try {
    return ok({ applications: await (await getReadRepo()).listApplications() });
  } catch (err) {
    return fail(err);
  }
}

const schema = z.object({ jobId: z.string().min(1) });

async function handlePOST(req: Request) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  try {
    const { jobId } = await readJson(req, schema);
    const { app } = await ensureApplication(jobId);
    return ok({ application: app });
  } catch (err) {
    return fail(err);
  }
}

export async function GET() { return withWorkspace(() => handleGET()); }

export async function POST(req: Request) { return withWorkspace(() => handlePOST(req)); }
