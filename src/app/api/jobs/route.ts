import { withWorkspace } from "@/lib/workspace";
import { getReadRepo } from "@/lib/public-repo";
import { connection } from "next/server";
import { fail, ok } from "@/lib/http";

async function handleGET() {
  await connection();
  try {
    const jobs = await (await getReadRepo()).listJobs({ limit: 1000 });
    return ok({ jobs });
  } catch (err) {
    return fail(err);
  }
}

export async function GET() { return withWorkspace(() => handleGET()); }
