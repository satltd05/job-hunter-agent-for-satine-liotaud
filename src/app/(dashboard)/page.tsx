import Link from "next/link";
import { Suspense } from "react";
import { ScoreHistogram } from "@/components/charts/ScoreHistogram";
import { SourceBars } from "@/components/charts/SourceBars";
import { FitDial } from "@/components/FitDial";
import { JobRow } from "@/components/jobs/JobRow";
import { SyncSummary } from "@/components/sync/SyncSummary";
import { ButtonLink, MethodBadge, ModeBadge, Panel, PanelHeader, Pill, Skeleton, SourceBadge } from "@/components/ui";
import { features } from "@/lib/config";
import { timeAgo } from "@/lib/format";
import { lastRunBySource, loadOverview } from "@/lib/queries";
import { MODE_LABEL, SOURCE_LIST } from "@/lib/sources";

const owner = process.env.OWNER_NAME?.trim() || "Satine Liotaud";

export default function OverviewPage() {
  return (
    <>
      <header className="mb-6">
        <h1 className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-semibold leading-[1.02] tracking-[-0.025em] text-ink">
          Job Hunter Agent <span className="font-normal text-mist">for {owner}</span>
        </h1>
        <Suspense fallback={<p className="mt-3 h-5" />}>
          <Subline />
        </Suspense>
      </header>
      <Suspense fallback={<OverviewSkeleton />}>
        <OverviewBody />
      </Suspense>
    </>
  );
}

async function Subline() {
  const { jobs, runs, freshLast24h: fresh } = await loadOverview();
  const lastFt = runs.find((r) => r.source === "france_travail" && r.status !== "error" && r.status !== "running");
  const cloud = !features.franceTravail
    ? "France Travail is not connected yet."
    : lastFt
      ? `Last successful cloud sync ${timeAgo(lastFt.startedAt)}.`
      : "No successful cloud sync yet.";
  return (
    <p className="mt-3 max-w-2xl text-base text-fog">
      {jobs.length === 0
        ? "Nothing collected yet. Upload your CV, then bring in offers from the cloud or your browser."
        : `${jobs.length} offers tracked, ${fresh} new in the last 24 hours. ${cloud}`}
    </p>
  );
}

function OverviewSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Skeleton className="h-72" />
      <Skeleton className="h-72" />
      <Skeleton className="h-24 xl:col-span-2" />
    </div>
  );
}

async function OverviewBody() {
  const { jobs, applications, runs, cv } = await loadOverview();
  const visible = jobs.filter((j) => j.status !== "dismissed");
  const scored = visible.filter((j) => j.score != null).sort((a, b) => (b.score! - a.score!) || (b.collectedAt > a.collectedAt ? 1 : -1));
  const best = scored[0];
  const sampleCount = jobs.filter((j) => j.isSample).length;
  const strong = scored.filter((j) => j.score! >= 8).length;
  const avg = scored.length ? scored.reduce((s, j) => s + j.score!, 0) / scored.length : null;
  const inProgress = applications.filter((a) => ["preparing", "ready", "gmail_draft"].includes(a.status)).length;
  const sent = applications.filter((a) => ["sent", "applied", "interview", "offer"].includes(a.status)).length;
  const last = lastRunBySource(runs);

  const stats = [
    { label: "Offers tracked", value: String(jobs.length) },
    { label: "Strong matches (8+)", value: String(strong) },
    { label: "Average fit", value: avg == null ? "–" : avg.toFixed(1) },
    { label: "Applications in progress", value: String(inProgress) },
    { label: "Sent or applied", value: String(sent) },
  ];

  return (
    <div className="space-y-4">
      {sampleCount > 0 ? (
        <p className="rounded-2xl border border-amber/25 bg-amber/[0.07] px-4 py-2.5 text-sm text-amber">
          {sampleCount} of these offers are fictional sample data for the demo. They carry a “Sample data” badge and can be
          removed in Settings.
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel strong className="p-6 sm:p-8">
          {best ? (
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
              <FitDial score={best.score} size={148} animate />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-fog">Best match right now</p>
                <h2 className="font-display mt-1 text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-[28px]">
                  {best.title}
                </h2>
                <p className="mt-1 text-mist">{[best.company, best.location].filter(Boolean).join(", ")}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <SourceBadge source={best.source} />
                  <ModeBadge mode={best.collectionMode} />
                  <MethodBadge method={best.scoreMethod} />
                </div>
                {best.scoreExplanation ? (
                  <p className="mt-4 max-w-prose text-sm leading-relaxed text-mist">{best.scoreExplanation}</p>
                ) : null}
                {best.matchingSkills.length ? (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {best.matchingSkills.slice(0, 6).map((s) => (
                      <Pill key={s} tone="mint">
                        {s}
                      </Pill>
                    ))}
                  </div>
                ) : null}
                <div className="mt-6 flex flex-wrap gap-2">
                  <ButtonLink href={`/jobs/${best.id}`} variant="primary">
                    Prepare application
                  </ButtonLink>
                  <ButtonLink href="/jobs" variant="secondary">
                    See all {visible.length} offers
                  </ButtonLink>
                </div>
              </div>
            </div>
          ) : (
            <GettingStarted hasCv={Boolean(cv)} hasJobs={jobs.length > 0} />
          )}
        </Panel>

        <Panel className="p-5">
          <PanelHeader
            title="Collection status"
            description="Two pipelines feed the dashboard."
            action={
              <ButtonLink href="/sync" size="sm" variant="ghost">
                Details
              </ButtonLink>
            }
          />
          <div className="mt-4">
            <SyncSummary lastBySource={last} franceTravailConfigured={features.franceTravail} />
          </div>
        </Panel>
      </div>

      <Panel className="px-2 py-4">
        <dl className="grid grid-cols-2 gap-y-4 sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-white/[0.08]">
          {stats.map((s) => (
            <div key={s.label} className="px-4">
              <dt className="text-xs text-fog">{s.label}</dt>
              <dd className="font-display mt-1 text-3xl font-semibold tabular text-ink">{s.value}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Panel className="p-5">
          <PanelHeader
            title="Top matches"
            action={
              <ButtonLink href="/jobs" size="sm" variant="ghost">
                All jobs
              </ButtonLink>
            }
          />
          <div className="mt-2 -mx-2">
            {scored.length > 1 ? (
              scored.slice(1, 7).map((j) => <JobRow key={j.id} job={j} compact />)
            ) : (
              <p className="px-2 py-6 text-sm text-fog">Scored offers will be listed here.</p>
            )}
          </div>
        </Panel>
        <Panel className="p-5">
          <PanelHeader title="Fit scores" description={`${scored.length} scored offers, by score.`} />
          <div className="mt-5">
            {scored.length ? <ScoreHistogram scores={scored.map((j) => j.score!)} /> : <p className="text-sm text-fog">No scores yet.</p>}
          </div>
        </Panel>
        <Panel className="p-5">
          <PanelHeader title="Offers by source" />
          <div className="mt-5">
            <SourceBars
              data={SOURCE_LIST.map((s) => ({
                id: s.id,
                label: s.label,
                color: s.color,
                modeLabel: MODE_LABEL[s.mode],
                count: jobs.filter((j) => j.source === s.id).length,
              }))}
            />
          </div>
        </Panel>
      </div>
    </div>
  );
}

function GettingStarted({ hasCv, hasJobs }: { hasCv: boolean; hasJobs: boolean }) {
  const steps = [
    { done: hasCv, title: "Upload your CV", body: "PDF or Word. Gemini reads it once to understand your profile.", href: "/cv", cta: "Upload CV" },
    {
      done: hasJobs,
      title: "Bring in job offers",
      body: "Run the France Travail sync, scan a job site with the Chrome extension, or load the sample data.",
      href: "/sync",
      cta: "Open sync",
    },
    { done: false, title: "Review your matches", body: "Every offer gets a 1–10 fit score with the reasons behind it.", href: "/jobs", cta: "See jobs" },
  ];
  return (
    <div>
      <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Three steps to your first match</h2>
      <ol className="mt-5 space-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className="glass-inset flex items-start gap-4 rounded-2xl p-4">
            <span
              className={
                "font-display grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold " +
                (s.done ? "bg-fit-hi text-night" : "bg-white/[0.08] text-mist")
              }
            >
              {s.done ? "✓" : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink">{s.title}</p>
              <p className="mt-0.5 text-sm text-fog">{s.body}</p>
            </div>
            {!s.done ? (
              <Link href={s.href} className="shrink-0 self-center text-sm text-iris hover:underline">
                {s.cta}
              </Link>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
