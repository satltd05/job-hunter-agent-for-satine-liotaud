import { disconnectGmail } from "@/lib/gmail";
import { fail, ok } from "@/lib/http";

export async function POST() {
  try {
    await disconnectGmail();
    return ok({ ok: true });
  } catch (err) {
    return fail(err);
  }
}
