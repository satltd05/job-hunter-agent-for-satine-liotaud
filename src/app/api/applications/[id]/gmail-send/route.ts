import { ownerGuard } from "@/lib/viewer";
import { z } from "zod";
import { sendWithApproval } from "@/lib/applications";
import { fail, ok, readJson } from "@/lib/http";

export const maxDuration = 60;

/**
 * Sends the application email. Requires `confirmed: true` plus the exact
 * recipient / subject / body the user reviewed in the approval dialog.
 */
const schema = z.object({
  confirmed: z.literal(true, { message: "Explicit approval is required" }),
  to: z.string().min(3),
  subject: z.string(),
  body: z.string(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const approval = await readJson(req, schema);
    return ok({ application: await sendWithApproval(id, approval) });
  } catch (err) {
    return fail(err);
  }
}
