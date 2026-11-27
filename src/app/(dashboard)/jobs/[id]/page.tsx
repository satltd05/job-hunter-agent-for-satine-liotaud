import { OwnerOnly } from "@/components/shell/AccessProvider";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ApplicationAssistant } from "@/components/applications/ApplicationAssistant";
import { FitDial } from "@/components/FitDial";
import { JobActions } from "@/components/jobs/JobActions";
import { MethodBadge, ModeBadge, Panel, PanelHeader, Pill, Skeleton, SourceBadge, buttonStyles } from "@/components/ui";
import { features } from "@/lib/config";
import { getReadRepo } from "@/lib/public-repo";
import { formatDate, formatDateTime } from "@/lib/format";
import { getIntegrationStatus } from "@/lib/status";

export default function JobPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-[70vh]" />}>
      <JobDetail params={params} />
    </Suspense>
  );
}

async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const repo = (await getReadRepo());
  const [job, application, cv, status] = await Promise.all([
    repo.getJob(id),
    repo.getApplicationByJob(id),
    repo.getActiveCv(),
    getIntegrationStatus(),
  ]);
  if (!job) notFound();

  const facts = [
    { label: "Contract", value: job.contractType },
    { label: "Location", value: job.location },
    { label: "Salary", value: job.salary },
    { label: "Remote", value: job.remote },
    { label: "Published", value: job.publishedAt ? formatDate(job.publishedAt) : null },
    { label: "Collected", value: formatDateTime(job.collectedAt) },
  ].filter((f) => f.value);

  return (
    <div className="space-y-4">
      <Link href="/jobs" className="inline-flex text-sm text-fog hover:text-ink">
        Back to all jobs
      </Link>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <Panel strong className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge source={job.source} />
              <ModeBadge mode={job.collectionMode} />
            </div>
            <h1 className="font-display mt-3 text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-[34px]">
              {job.title}
            </h1>
            <p className="mt-1 text-lg text-mist">{job.company ?? "Company not specified"}</p>
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
              {facts.map((f) => (
                <div key={f.label}>
                  <dt className="text-xs text-fog">{f.label}</dt>
                  <dd className="text-sm text-ink">{f.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6 flex flex-wrap items-start justify-between gap-3">
              <OwnerOnly><JobActions jobId={job.id} status={job.status} hasCv={Boolean(cv)} /></OwnerOnly>
              {job.url ? (
                <a href={job.url} target="_blank" rel="noreferrer" className={buttonStyles("secondary", "sm")}>
                  Open original offer <ExternalLink className="size-3.5" aria-hidden />
                </a>
              ) : job.isSample ? (
                <span className="text-xs text-amber">Fictional offer: no original page</span>
              ) : null}
            </div>
          </Panel>

          <Panel className="p-6">
            <PanelHeader title="Job description" />
            {job.description ? (
              <div className="mt-4 max-w-[75ch] whitespace-pre-line text-sm leading-relaxed text-mist">{job.description}</div>
            ) : (
              <p className="mt-3 text-sm text-fog">
                Only the search-result summary was collected. Open the offer in Chrome and click Scan on the offer page to
                bring in the full description (the score improves with it).
              </p>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel className="p-6">
            <div className="flex items-start gap-5">
              <FitDial score={job.score} size={104} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-semibold text-ink">Fit with your CV</h2>
                  <MethodBadge method={job.scoreMethod} />
                </div>
                <p className="mt-2 text-sm leading-relaxed text-mist">
                  {job.scoreExplanation ??
                    (cv ? "Not scored yet. Use Re-score, or wait for the next automatic scoring pass." : "Upload your CV to get a score.")}
                </p>
                {job.scoredAt ? <p className="mt-2 text-xs text-dim">Scored {formatDateTime(job.scoredAt)}</p> : null}
                {job.scoreError ? <p className="mt-2 text-xs text-amber">{job.scoreError}</p> : null}
              </div>
            </div>
            {job.matchingSkills.length || job.missingSkills.length ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-fog">You already have</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {job.matchingSkills.length ? (
                      job.matchingSkills.map((s) => (
                        <Pill key={s} tone="mint">
                          {s}
                        </Pill>
                      ))
                    ) : (
                      <span className="text-sm text-dim">None detected</span>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-xs text-fog">Missing or weak in your CV</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {job.missingSkills.length ? (
                      job.missingSkills.map((s) => <Pill key={s}>{s}</Pill>)
                    ) : (
                      <span className="text-sm text-dim">Nothing major</span>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </Panel>

          <Panel className="p-6">
            <PanelHeader title="Application assistant" description="Nothing is ever sent without your explicit approval." />
            <div className="mt-5">
              <OwnerOnly><ApplicationAssistant
                key={application?.id ?? "none"}
                jobId={job.id}
                initial={application}
                gmail={{ configured: status.gmail.configured, connected: status.gmail.connected, email: status.gmail.email }}
                hasCv={Boolean(cv)}
                isSample={job.isSample}
                geminiConfigured={features.gemini}
              /></OwnerOnly>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
