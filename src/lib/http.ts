import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { ApplicationError } from "./applications";
import { CvParseError } from "./cv-parse";
import { FranceTravailError } from "./france-travail";
import { GeminiError } from "./gemini";
import { GmailError } from "./gmail";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(err: unknown) {
  if (err instanceof HttpError || err instanceof ApplicationError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof CvParseError) return NextResponse.json({ error: err.message }, { status: 400 });
  if (err instanceof GmailError) {
    return NextResponse.json({ error: err.message }, { status: err.status === 401 ? 401 : 502 });
  }
  if (err instanceof GeminiError) {
    return NextResponse.json({ error: err.message }, { status: err.quota ? 429 : 502 });
  }
  if (err instanceof FranceTravailError) return NextResponse.json({ error: err.message }, { status: 502 });
  console.error(err);
  return NextResponse.json({ error: (err as Error)?.message ?? "Unexpected error" }, { status: 500 });
}

export async function readJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(400, `${issue?.path.join(".") || "body"}: ${issue?.message ?? "invalid"}`);
  }
  return parsed.data;
}
