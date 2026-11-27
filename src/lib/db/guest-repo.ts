import "server-only";
import { createClient } from "@supabase/supabase-js";
import { config } from "../config";
import { EMPTY, FileRepo, type FileDb } from "./file-repo";
import type { Job } from "../types";
import { consumeQuota } from "../quota";
import { headers } from "next/headers";
import { createHash } from "node:crypto";

/** Reuses the existing repository operations with a private, versioned row per visitor. */
export class GuestRepo extends FileRepo {
  private db = createClient(config.supabase.url!, config.supabase.serviceRoleKey!, { auth: { persistSession: false, autoRefreshToken: false } });
  constructor(private id: string) { super("unused", true); }
  async initialize(jobs: Job[]) {
    const { data, error } = await this.db.from("guest_workspaces").select("id").eq("id", this.id).maybeSingle();
    if (error) throw new Error("Anonymous storage unavailable");
    if (data) return;
    const h = await headers();
    const ip = h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for") ?? "local";
    const bucket = createHash("sha256").update(ip).digest("hex").slice(0, 24);
    if (!(await consumeQuota(`guest:new:${bucket}`, 15, 86400)) || !(await consumeQuota("guest:new:global", 150, 86400))) throw new Error("Anonymous session allowance reached. Please reuse this browser.");
    await this.db.rpc("purge_expired_guests");
    const value = { ...structuredClone(EMPTY), jobs };
    const result = await this.db.from("guest_workspaces").insert({ id: this.id, data: value, revision: 0, expires_at: new Date(Date.now() + 86400000).toISOString() });
    if (result.error && result.error.code !== "23505") throw new Error("Anonymous workspace unavailable");
  }
  private async row() {
    const { data, error } = await this.db.from("guest_workspaces").select("data,revision").eq("id", this.id).gt("expires_at", new Date().toISOString()).single();
    if (error) throw new Error("Anonymous session expired. Refresh the page.");
    return data as { data: FileDb; revision: number };
  }
  protected async snapshot(): Promise<FileDb> { return (await this.row()).data; }
  protected async mutate<T>(fn: (db: FileDb) => T | Promise<T>): Promise<T> {
    for (let retry = 0; retry < 8; retry++) {
      const row = await this.row();
      const result = await fn(row.data);
      // Gmail is unavailable for visitors; retaining original CV binaries is unnecessary.
      for (const cv of row.data.cvs) cv.fileBase64 = null;
      const { data, error } = await this.db.from("guest_workspaces").update({ data: row.data, revision: row.revision + 1 })
        .eq("id", this.id).eq("revision", row.revision).select("id");
      if (error) throw new Error("Could not save anonymous workspace");
      if (data?.length) return result;
    }
    throw new Error("Workspace busy. Please retry.");
  }
}
