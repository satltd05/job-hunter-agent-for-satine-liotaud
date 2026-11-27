import { resolveWorkspace } from "./workspace";
import { workspaceContext } from "./workspace-context";
import "server-only";
import type { Repo } from "./db/repo";
import { publicJob, publicRun } from "./visibility";

/** A request-scoped read boundary. Never expose the owner's personal workspace. */
export function publicRepo(repo: Repo): Repo {
  return new Proxy(repo, {
    get(target, key) {
      switch (key) {
        case "then": return undefined;
        case "kind": return target.kind;
        case "persistent": return target.persistent;
        case "listJobs": return async (opts: { limit?: number }) =>
          (await target.listJobs(opts)).filter(j => !j.isSample).map(publicJob);
        case "getJob": return async (id: string) => {
          const job = await target.getJob(id);
          return job && !job.isSample ? publicJob(job) : null;
        };
        case "listSyncRuns": return async (opts: Parameters<Repo["listSyncRuns"]>[0]) =>
          (await target.listSyncRuns(opts)).map(publicRun);
        case "getActiveCv": case "getApplication": case "getApplicationByJob": case "getSetting":
          return async () => null;
        case "listApplications": return async () => [];
        default: return async () => { throw new Error("Owner access required"); };
      }
    },
  });
}

export async function getReadRepo(): Promise<Repo> {
  return workspaceContext.getStore()?.repo ?? (await resolveWorkspace()).repo;
}
