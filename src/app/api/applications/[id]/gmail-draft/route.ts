import { ownerGuard } from "@/lib/viewer";
import { saveGmailDraft } from "@/lib/applications";
import { fail, ok } from "@/lib/http";

export const maxDuration = 60;

/** Create / refresh the Gmail draft. This never sends the email. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await ownerGuard(_req);
  if (denied) return denied;
  try {
    const { id } = await params;
    return ok({ application: await saveGmailDraft(id) });
  } catch (err) {
    return fail(err);
  }
}
