import { ownerGuard } from "@/lib/viewer";
import { connection } from "next/server";
import { buildLetterPdf } from "@/lib/applications";
import { getRepo } from "@/lib/db";
import { fail, HttpError } from "@/lib/http";

/** Download the cover letter as a PDF (to upload on job-site application forms). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await ownerGuard(_req);
  if (denied) return denied;
  await connection();
  try {
    const { id } = await params;
    const app = await getRepo().getApplication(id);
    if (!app) throw new HttpError(404, "Application not found");
    const { bytes, fileName } = await buildLetterPdf(app);
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return fail(err);
  }
}
