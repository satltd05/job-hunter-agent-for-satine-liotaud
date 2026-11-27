import { workspaceContext } from "../workspace-context";
import "server-only";
import path from "node:path";
import { config, features } from "../config";
import type { Repo } from "./repo";
import { FileRepo } from "./file-repo";
import { SupabaseRepo } from "./supabase-repo";

let instance: Repo | null = null;

/** Supabase when configured, otherwise a local JSON file (temporary on Vercel). */
export function getRepo(): Repo {
  const scoped = workspaceContext.getStore();
  if (scoped) return scoped.repo;
  if (instance) return instance;
  if (features.supabase) {
    instance = new SupabaseRepo(config.supabase.url!, config.supabase.serviceRoleKey!);
  } else if (config.localDbPath) {
    instance = new FileRepo(config.localDbPath, true);
  } else if (config.isDeployed) {
    instance = new FileRepo("/tmp/job-hunter-agent/db.json", false);
  } else {
    instance = new FileRepo(path.join(process.cwd(), ".data", "db.json"), true);
  }
  return instance;
}

export type { Repo } from "./repo";
