import { withWorkspace } from "@/lib/workspace";
import { ownerGuard } from "@/lib/viewer";
import { z } from "zod";
import { getRepo } from "@/lib/db";
import { fail, HttpError, ok, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  status: z.enum(["preparing", "ready", "gmail_draft", "sent", "applied", "interview", "offer", "rejected"]).optional(),
  letterLanguage: z.enum(["fr", "en"]).optional(),
  coverLetter: z.string().max(20000).nullable().optional(),
  recipientEmail: z
    .string()
    .trim()
    .max(200)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v)),
  emailSubject: z.string().max(300).nullable().optional(),
  emailBody: z.string().max(20000).nullable().optional(),
  attachCv: z.boolean().optional(),
  notes: z.string().max(5000).nullable().optional(),
});

async function handlePATCH(req: Request, { params }: Ctx) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const patch = await readJson(req, patchSchema);
    const repo = getRepo();
    const current = await repo.getApplication(id);
    if (!current) throw new HttpError(404, "Application not found");
    if (patch.status === "sent" && !current.sentAt) {
      throw new HttpError(400, "Use the Gmail send button (with approval) or mark it as 'Applied (other channel)'.");
    }
    const app = await repo.updateApplication(id, patch);
    return ok({ application: app });
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) { return withWorkspace(() => handlePATCH(req, ctx)); }
