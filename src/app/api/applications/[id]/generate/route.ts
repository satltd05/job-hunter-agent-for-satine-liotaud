import { withWorkspace } from "@/lib/workspace";
import { ownerGuard } from "@/lib/viewer";
import { z } from "zod";
import { generateForApplication } from "@/lib/applications";
import { fail, ok, readJson } from "@/lib/http";

export const maxDuration = 180;

const schema = z.object({ language: z.enum(["fr", "en"]).default("fr") });

async function handlePOST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const { language } = await readJson(req, schema);
    const { app, warning } = await generateForApplication(id, language);
    return ok({ application: app, warning: warning ?? null });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) { return withWorkspace(() => handlePOST(req, ctx)); }
