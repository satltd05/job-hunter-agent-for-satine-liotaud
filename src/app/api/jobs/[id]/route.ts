import { withWorkspace } from "@/lib/workspace";
import { getReadRepo } from "@/lib/public-repo";
import { ownerGuard } from "@/lib/viewer";
import { connection } from "next/server";
import { z } from "zod";
import { getRepo } from "@/lib/db";
import { fail, HttpError, ok, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

async function handleGET(_req: Request, { params }: Ctx) {
  await connection();
  try {
    const { id } = await params;
    const repo = (await getReadRepo());
    const job = await repo.getJob(id);
    if (!job) throw new HttpError(404, "Job not found");
    return ok({ job, application: await repo.getApplicationByJob(id) });
  } catch (err) {
    return fail(err);
  }
}

const patchSchema = z.object({ status: z.enum(["new", "shortlisted", "dismissed"]) });

async function handlePATCH(req: Request, { params }: Ctx) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const { status } = await readJson(req, patchSchema);
    const job = await getRepo().updateJob(id, { status });
    if (!job) throw new HttpError(404, "Job not found");
    return ok({ job });
  } catch (err) {
    return fail(err);
  }
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) { return withWorkspace(() => handleGET(req, ctx)); }

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) { return withWorkspace(() => handlePATCH(req, ctx)); }
