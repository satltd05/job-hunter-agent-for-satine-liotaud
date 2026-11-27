import { withWorkspace } from "@/lib/workspace";
import { ownerGuard } from "@/lib/viewer";
import { fail, HttpError, ok } from "@/lib/http";
import { scoreOne } from "@/lib/scoring";

export const maxDuration = 60;

async function handlePOST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await ownerGuard(_req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const { job, error } = await scoreOne(id);
    if (!job) throw new HttpError(404, error ?? "Job not found");
    if (error === "Upload your CV first") throw new HttpError(400, error);
    return ok({ job, warning: error ?? null });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) { return withWorkspace(() => handlePOST(req, ctx)); }
