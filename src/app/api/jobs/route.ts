import { connection } from "next/server";
import { getRepo } from "@/lib/db";
import { fail, ok } from "@/lib/http";

export async function GET() {
  await connection();
  try {
    const jobs = await getRepo().listJobs({ limit: 1000 });
    return ok({ jobs });
  } catch (err) {
    return fail(err);
  }
}
