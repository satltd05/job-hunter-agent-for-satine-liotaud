import { workspaceContext } from "./workspace-context";
import "server-only";
import { cookies, headers } from "next/headers";
import { isOwnerSession, SESSION_COOKIE } from "./auth";
import { connection, NextResponse } from "next/server";

/** Server components / route handlers: is the current request from the owner? */
export async function isOwner(): Promise<boolean> {
  await connection();
  const store = await cookies();
  return isOwnerSession(store.get(SESSION_COOKIE)?.value);
}

export async function ownerGuard(req?: Request, oauthCallback = false): Promise<NextResponse | null> {
  const h = req?.headers ?? await headers();
  if (!oauthCallback && h.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Cross-origin action refused" }, { status: 403 });
  }
  if (req && !oauthCallback) {
    const origin = req.headers.get("origin");
    if (req.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(req.url).origin)) {
      return NextResponse.json({ error: "Cross-origin action refused" }, { status: 403 });
    }
  }
  if (workspaceContext.getStore()?.guestId || await isOwner()) return null;
  return NextResponse.json({ error: "This action belongs to the private owner workspace." }, { status: 403 });
}
