import { getReadRepo } from "@/lib/public-repo";
import { connection } from "next/server";
import { fail, ok } from "@/lib/http";

export async function GET() {
  await connection();
  try {
    const jobs = await (await getReadRepo()).listJobs({ limit: 1000 });
    return ok({ jobs });
  } catch (err) {
    return fail(err);
  }
}
