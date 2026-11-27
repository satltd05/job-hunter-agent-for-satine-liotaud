import { connection } from "next/server";
import { z } from "zod";
import { ensureApplication } from "@/lib/applications";
import { getRepo } from "@/lib/db";
import { fail, ok, readJson } from "@/lib/http";

export async function GET() {
  await connection();
  try {
    return ok({ applications: await getRepo().listApplications() });
  } catch (err) {
    return fail(err);
  }
}

const schema = z.object({ jobId: z.string().min(1) });

export async function POST(req: Request) {
  try {
    const { jobId } = await readJson(req, schema);
    const { app } = await ensureApplication(jobId);
    return ok({ application: app });
  } catch (err) {
    return fail(err);
  }
}
