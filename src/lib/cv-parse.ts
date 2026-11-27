import "server-only";

export const MAX_CV_BYTES = 4 * 1024 * 1024;

export const CV_MIME = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

export class CvParseError extends Error {}

export function detectCvType(fileName: string, mimeType: string): "pdf" | "docx" {
  const lower = fileName.toLowerCase();
  if (mimeType === CV_MIME.pdf || lower.endsWith(".pdf")) return "pdf";
  if (mimeType === CV_MIME.docx || lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".doc")) {
    throw new CvParseError("Old .doc files are not supported: in Word, use File → Save As → .docx or PDF.");
  }
  throw new CvParseError("Unsupported file type: upload a PDF or a Word (.docx) CV.");
}

export function cleanText(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export async function extractCvText(buffer: Buffer, kind: "pdf" | "docx"): Promise<string> {
  if (kind === "pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    return cleanText(Array.isArray(text) ? text.join("\n") : text);
  }
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer });
  return cleanText(value);
}
