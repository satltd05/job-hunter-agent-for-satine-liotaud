import { connection } from "next/server";
import { fail, ok } from "@/lib/http";
import { getIntegrationStatus } from "@/lib/status";

export async function GET() {
  await connection();
  try {
    return ok(await getIntegrationStatus());
  } catch (err) {
    return fail(err);
  }
}
