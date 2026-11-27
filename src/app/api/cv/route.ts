import { workspaceContext } from "@/lib/workspace-context";
import { withWorkspace } from "@/lib/workspace";
import { getReadRepo } from "@/lib/public-repo";
import { ownerGuard } from "@/lib/viewer";
import { after, connection } from "next/server";
import { features } from "@/lib/config";
import { CvParseError, detectCvType, extractCvText, MAX_CV_BYTES, CV_MIME } from "@/lib/cv-parse";
import { getRepo } from "@/lib/db";
import { extractCvProfile, transcribePdf } from "@/lib/gemini";
import { heuristicProfile } from "@/lib/heuristic";
import { fail, HttpError, ok } from "@/lib/http";
import { scorePending } from "@/lib/scoring";
import type { CvProfileData, ScoreMethod } from "@/lib/types";

export const maxDuration = 120;

async function handleGET() {
  await connection();
  try {
    const cv = await (await getReadRepo()).getActiveCv();
    if (!cv) return ok({ cv: null });
    const { fileBase64: _f, rawText, ...rest } = cv;
    void _f;
    return ok({ cv: { ...rest, textLength: rawText.length, textPreview: rawText.slice(0, 1200) } });
  } catch (err) {
    return fail(err);
  }
}

async function handlePOST(req: Request) {
  const denied = await ownerGuard(req);
  if (denied) return denied;
  try {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "Attach a file in the 'file' field.");
    if (file.size === 0) throw new HttpError(400, "The file is empty.");
    if (file.size > MAX_CV_BYTES) throw new HttpError(413, "CV too large (max 4 MB).");

    const kind = detectCvType(file.name, file.type);
    const buffer = Buffer.from(await file.arrayBuffer());
    const warnings: string[] = [];

    let text = await extractCvText(buffer, kind).catch((e: Error) => {
      warnings.push(`Text extraction issue: ${e.message}`);
      return "";
    });
    if (text.length < 200 && kind === "pdf" && features.gemini) {
      // Probably a scanned PDF: let Gemini read it.
      const transcribed = await transcribePdf(buffer.toString("base64")).catch(() => "");
      if (transcribed.length > text.length) {
        text = transcribed;
        warnings.push("Scanned PDF detected: text was transcribed by Gemini.");
      }
    }
    if (text.length < 50) {
      throw new CvParseError("Could not read any text from this CV. Export it again as a text-based PDF or .docx.");
    }

    let profile: CvProfileData;
    let method: ScoreMethod = "heuristic";
    if (features.gemini) {
      try {
        profile = await extractCvProfile(text);
        method = "gemini";
      } catch (err) {
        warnings.push(`Gemini profile extraction failed, heuristic used: ${(err as Error).message.slice(0, 160)}`);
        profile = heuristicProfile(text);
      }
    } else {
      profile = heuristicProfile(text);
    }

    const repo = getRepo();
    const cv = await repo.saveCv({
      fileName: file.name.slice(0, 200),
      mimeType: kind === "pdf" ? CV_MIME.pdf : CV_MIME.docx,
      fileSize: file.size,
      rawText: text,
      profile,
      method,
      uploadedAt: new Date().toISOString(),
      fileBase64: buffer.toString("base64"),
    });

    // Scores were computed against the previous CV: recompute them.
    const cleared = await repo.clearAllScores();
    const scope = workspaceContext.getStore();
    const scoring = () => scorePending({ limit: scope ? 10 : 40, timeBudgetMs: 100_000 }).catch(() => undefined);
    after(() => scope ? workspaceContext.run(scope, scoring) : scoring());

    const { rawText: _t, ...rest } = cv;
    void _t;
    return ok({ cv: { ...rest, textLength: text.length }, warnings, rescoring: cleared });
  } catch (err) {
    return fail(err);
  }
}

export async function GET() { return withWorkspace(() => handleGET()); }

export async function POST(req: Request) { return withWorkspace(() => handlePOST(req)); }
