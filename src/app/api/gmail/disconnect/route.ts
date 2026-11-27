import { ownerGuard } from "@/lib/viewer";
import { disconnectGmail } from "@/lib/gmail";
import { fail, ok } from "@/lib/http";

export async function POST() {
  const denied = await ownerGuard();
  if (denied) return denied;
  try {
    await disconnectGmail();
    return ok({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
