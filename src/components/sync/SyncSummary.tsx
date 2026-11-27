import { Cloud, Puzzle } from "lucide-react";
import { StatusDot } from "@/components/ui";
import { formatDateTime, nextCloudRun, scheduleLabel, timeAgo } from "@/lib/format";
import { BROWSER_SOURCES } from "@/lib/sources";
import type { SyncRun } from "@/lib/types";

function runState(run: SyncRun | undefined): "ok" | "warn" | "error" | "off" {
  if (!run) return "off";
  if (run.status === "success") return "ok";
  if (run.status === "partial" || run.status === "running") return "warn";
  return "error";
}

/** Cloud vs browser collection, side by side, with what each requires. */
export function SyncSummary({
  lastBySource,
  franceTravailConfigured,
}: {
  lastBySource: Partial<Record<SyncRun["source"], SyncRun>>;
  franceTravailConfigured: boolean;
}) {
  const ft = lastBySource.france_travail;
  const next = nextCloudRun();
  return (
    <div className="grid gap-3">
      <div className="glass-inset rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-medium text-ink">
            <Cloud className="size-4 text-fit-hi" aria-hidden />
            Cloud collection
          </p>
          <span className="text-xs text-fog">Automatic, {scheduleLabel()} (Paris)</span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 text-sm">
          <span className="flex items-center gap-2 text-mist">
            <StatusDot state={franceTravailConfigured ? runState(ft) : "off"} />
            France Travail API
          </span>
          <span className="text-right text-xs text-fog tabular">
            {franceTravailConfigured
              ? ft
                ? `Last run ${timeAgo(ft.startedAt)}, ${ft.found} offers`
                : "No run yet"
              : "Credentials missing"}
          </span>
        </div>
        <p className="mt-2 text-xs text-dim">
          Runs on Vercel even when your computer is off. Next run around {formatDateTime(next.toISOString())}.
        </p>
      </div>

      <div className="glass-inset rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-medium text-ink">
            <Puzzle className="size-4 text-iris" aria-hidden />
            Browser collection
          </p>
          <span className="text-xs text-fog">You click Scan</span>
        </div>
        <ul className="mt-3 space-y-2">
          {BROWSER_SOURCES.map((s) => {
            const run = lastBySource[s.id];
            return (
              <li key={s.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 text-mist">
                  <StatusDot state={runState(run)} />
                  {s.label}
                </span>
                <span className="text-xs text-fog tabular">
                  {run ? `${timeAgo(run.startedAt)}, ${run.found} found` : "Not scanned yet"}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-dim">Needs Chrome open with the extension, on pages you can see yourself.</p>
      </div>
    </div>
  );
}
