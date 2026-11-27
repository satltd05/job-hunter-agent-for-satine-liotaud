import { NextResponse } from "next/server";
import { getIngestToken, verifyBearer } from "@/lib/auth";
import { config } from "@/lib/config";
import { getRepo } from "@/lib/db";
import { fail, HttpError } from "@/lib/http";
import { getSearchPrefs } from "@/lib/settings";
import { corsHeaders } from "../cors";

export function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

/** Used by the extension's "Test connection" and "Open my searches" buttons. */
export async function GET(req: Request) {
  const headers = corsHeaders(req);
  try {
    if (!(await verifyBearer(req.headers.get("authorization"), await getIngestToken()))) {
      throw new HttpError(401, "Invalid extension token");
    }
    const prefs = await getSearchPrefs(getRepo());
    return NextResponse.json(
      { ok: true, ownerName: config.ownerName, keywords: prefs.keywords, location: prefs.locationLabel },
      { headers },
    );
  } catch (err) {
    const res = fail(err);
    for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
    return res;
  }
}
