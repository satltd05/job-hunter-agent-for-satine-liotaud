/** RFC 5322 / MIME message builder for the Gmail API (`raw` field). Pure & testable. */

export interface MimeAttachment {
  filename: string;
  mimeType: string;
  contentBase64: string;
}

export interface MimeMessageInput {
  to?: string | null;
  subject: string;
  body: string;
  attachments?: MimeAttachment[];
  boundary?: string;
}

const CRLF = "\r\n";

function isAscii(s: string): boolean {
  return /^[\x20-\x7e]*$/.test(s);
}

export function encodeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, " ").trim();
  return isAscii(clean) ? clean : `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function wrap76(b64: string): string {
  return b64.replace(/.{1,76}/g, (m) => m + CRLF).trimEnd();
}

function asciiFallbackName(name: string): string {
  return name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i.test(email.trim());
}

export function buildMimeMessage(input: MimeMessageInput): string {
  const headers = [
    "MIME-Version: 1.0",
    input.to ? `To: ${input.to.replace(/[\r\n]/g, "")}` : null,
    `Subject: ${encodeHeader(input.subject)}`,
  ].filter(Boolean) as string[];

  const bodyPart = [
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(Buffer.from(input.body.replace(/\r?\n/g, CRLF), "utf8").toString("base64")),
  ].join(CRLF);

  const attachments = input.attachments ?? [];
  if (attachments.length === 0) {
    return [...headers, bodyPart].join(CRLF);
  }

  const boundary = input.boundary ?? `jh_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const parts = [bodyPart];
  for (const a of attachments) {
    const fallback = asciiFallbackName(a.filename);
    parts.push(
      [
        `Content-Type: ${a.mimeType}; name="${fallback}"`,
        `Content-Disposition: attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(a.filename)}`,
        "Content-Transfer-Encoding: base64",
        "",
        wrap76(a.contentBase64.replace(/\s+/g, "")),
      ].join(CRLF),
    );
  }
  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    ...parts.map((p) => `--${boundary}${CRLF}${p}`),
    `--${boundary}--`,
  ].join(CRLF);
}

export function toBase64Url(raw: string): string {
  return Buffer.from(raw, "utf8").toString("base64url");
}
