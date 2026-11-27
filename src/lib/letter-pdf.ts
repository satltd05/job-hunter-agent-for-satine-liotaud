import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 64;

/** Replace characters the standard (WinAnsi) PDF fonts cannot encode. */
function sanitizer(font: PDFFont) {
  const cache = new Map<string, string>();
  return (text: string) =>
    [...text.replace(/\t/g, "    ")]
      .map((ch) => {
        if (cache.has(ch)) return cache.get(ch)!;
        let out = ch;
        try {
          font.encodeText(ch);
        } catch {
          out = ch === "’" || ch === "‘" ? "'" : ch === "“" || ch === "”" ? '"' : "?";
        }
        cache.set(ch, out);
        return out;
      })
      .join("");
}

function wrapLine(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) current = candidate;
    else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function renderLetterPdf(input: {
  senderName: string;
  language: "fr" | "en";
  subject: string;
  body: string;
  date?: Date;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(input.subject);
  pdf.setAuthor(input.senderName);
  pdf.setCreator("Job Hunter Agent");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const clean = sanitizer(regular);
  const maxWidth = A4[0] - MARGIN * 2;

  let page = pdf.addPage(A4);
  let y = A4[1] - MARGIN;
  const ensure = (h: number) => {
    if (y - h < MARGIN) {
      page = pdf.addPage(A4);
      y = A4[1] - MARGIN;
    }
  };

  page.drawText(clean(input.senderName), { x: MARGIN, y, size: 16, font: bold, color: rgb(0.1, 0.1, 0.18) });
  y -= 30;

  const date = new Intl.DateTimeFormat(input.language === "fr" ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(input.date ?? new Date());
  const dateText = clean(input.language === "fr" ? `Le ${date}` : date);
  page.drawText(dateText, {
    x: A4[0] - MARGIN - regular.widthOfTextAtSize(dateText, 10.5),
    y,
    size: 10.5,
    font: regular,
    color: rgb(0.3, 0.3, 0.35),
  });
  y -= 34;

  const subjectLabel = input.language === "fr" ? "Objet : " : "Subject: ";
  for (const line of wrapLine(clean(subjectLabel + input.subject), bold, 11.5, maxWidth)) {
    ensure(16);
    page.drawText(line, { x: MARGIN, y, size: 11.5, font: bold, color: rgb(0.1, 0.1, 0.18) });
    y -= 16;
  }
  y -= 14;

  const size = 11;
  const lineHeight = 15.5;
  for (const paragraph of input.body.replace(/\r\n/g, "\n").split("\n")) {
    if (paragraph.trim() === "") {
      y -= lineHeight * 0.6;
      continue;
    }
    for (const line of wrapLine(clean(paragraph), regular, size, maxWidth)) {
      ensure(lineHeight);
      page.drawText(line, { x: MARGIN, y, size, font: regular, color: rgb(0.12, 0.12, 0.16) });
      y -= lineHeight;
    }
  }
  return pdf.save();
}

export function letterFileName(senderName: string, language: "fr" | "en"): string {
  const base = language === "fr" ? "Lettre_de_motivation" : "Cover_letter";
  const name = senderName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return `${base}_${name || "candidate"}.pdf`;
}
