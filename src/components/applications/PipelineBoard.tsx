"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FitDial } from "@/components/FitDial";
import { Pill, SampleBadge, SourceBadge } from "@/components/ui";
import { api } from "@/lib/client-api";
import { timeAgo } from "@/lib/format";
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABEL } from "@/lib/sources";
import type { Application, ApplicationStatus, Job } from "@/lib/types";

const COLUMNS: { title: string; hint: string; statuses: ApplicationStatus[] }[] = [
  { title: "Preparing", hint: "Letter and email in progress", statuses: ["preparing", "ready", "gmail_draft"] },
  { title: "Applied", hint: "Sent by Gmail or another channel", statuses: ["sent", "applied"] },
  { title: "Interviewing", hint: "In the recruiter's process", statuses: ["interview"] },
  { title: "Closed", hint: "Offer received or rejected", statuses: ["offer", "rejected"] },
];

export function PipelineBoard({ items }: { items: { app: Application; job: Job | null }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function move(app: Application, status: ApplicationStatus) {
    setBusy(app.id);
    setError(null);
    try {
      await api(`/api/applications/${app.id}`, { method: "PATCH", json: { status } });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const list = items.filter((i) => col.statuses.includes(i.app.status));
          return (
            <section key={col.title} className="glass flex min-h-48 flex-col rounded-3xl p-4" aria-label={col.title}>
              <header className="mb-3 flex items-baseline justify-between gap-2 px-1">
                <h2 className="font-display text-base font-semibold text-ink">{col.title}</h2>
                <span className="tabular text-sm text-fog">{list.length}</span>
              </header>
              <p className="mb-3 px-1 text-xs text-dim">{col.hint}</p>
              <ul className="space-y-2">
                {list.map(({ app, job }) => (
                  <li key={app.id} className="glass-inset rounded-2xl p-3">
                    <div className="flex items-start gap-3">
                      <FitDial score={job?.score ?? null} size={38} />
                      <div className="min-w-0 flex-1">
                        <Link href={job ? `/jobs/${job.id}` : "#"} className="block truncate text-sm font-medium text-ink hover:underline">
                          {job?.title ?? "Deleted offer"}
                        </Link>
                        <p className="truncate text-xs text-fog">{job?.company ?? "—"}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {job ? <SourceBadge source={job.source} /> : null}
                          {job?.isSample ? <SampleBadge /> : null}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      {app.status === "sent" ? (
                        <Pill tone="ok">Sent via Gmail</Pill>
                      ) : (
                        <label className="min-w-0">
                          <span className="sr-only">Status for {job?.title}</span>
                          <select
                            value={app.status}
                            disabled={busy === app.id}
                            onChange={(e) => move(app, e.target.value as ApplicationStatus)}
                            className="h-8 max-w-full rounded-lg border border-white/10 bg-white/[0.05] px-2 text-xs text-ink"
                          >
                            {APPLICATION_STATUSES.filter((s) => s.id !== "sent").map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <span className="shrink-0 text-[11px] text-dim">{timeAgo(app.updatedAt)}</span>
                    </div>
                    {app.status !== "sent" ? <p className="sr-only">{APPLICATION_STATUS_LABEL[app.status]}</p> : null}
                  </li>
                ))}
                {list.length === 0 ? <li className="px-1 text-xs text-dim">Nothing here yet.</li> : null}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
