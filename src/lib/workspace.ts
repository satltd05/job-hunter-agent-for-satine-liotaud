import "server-only";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { getRepo } from "./db";
import { GuestRepo } from "./db/guest-repo";
import { GUEST_COOKIE, GUEST_HEADER, verifyGuestToken } from "./guest-auth";
import { workspaceContext } from "./workspace-context";
import { publicJob } from "./visibility";
import { isOwnerSession, SESSION_COOKIE } from "./auth";

export const resolveWorkspace = cache(async () => {
  await connection();
  const store = await cookies();
  if (await isOwnerSession(store.get(SESSION_COOKIE)?.value)) return { repo: getRepo(), guestId: null };
  const h = await headers();
  const id = await verifyGuestToken(h.get(GUEST_HEADER) ?? store.get(GUEST_COOKIE)?.value);
  if (!id) throw new Error("Anonymous session unavailable. Refresh the page.");
  const repo = new GuestRepo(id);
  await repo.initialize((await getRepo().listJobs({ limit: 100 })).filter(j => !j.isSample).map(publicJob));
  return { repo, guestId: id };
});

export async function withWorkspace<T>(fn: () => Promise<T>): Promise<T> {
  const existing = workspaceContext.getStore();
  if (existing) return fn();
  const scope = await resolveWorkspace();
  return scope.guestId ? workspaceContext.run({ repo: scope.repo, guestId: scope.guestId }, fn) : fn();
}
