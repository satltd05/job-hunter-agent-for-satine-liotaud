import { ApifySyncControl } from "@/components/sync/ApifySyncControl";
import { getIntegrationStatus } from "@/lib/status";
import { OwnerOnly } from "@/components/shell/AccessProvider";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { RescoreButtons } from "@/components/sync/RescoreButtons";
import { RunFranceTravailButton } from "@/components/sync/RunFranceTravailButton";
import { isFranceTravailAuthBlocked, SyncSummary } from "@/components/sync/SyncSummary";
import { Panel, PanelHeader, PageHeader, Pill, Skeleton, SourceBadge, StatusDot } from "@/components/ui";
import { features } from "@/lib/config";
import { getReadRepo } from "@/lib/public-repo";
import { formatDateTime, scheduleLabel } from "@/lib/format";
import { lastRunBySource } from "@/lib/queries";
import type { SyncRun } from "@/lib/types";

export const metadata: Metadata = { title: "Sync status" };

export default function SyncPage() {
  return (
    <>
      <PageHeader
        title="Sync status"
        description="Offers come from two pipelines: an automatic cloud job for France Travail, and the Chrome extension for the four job sites that only work in your own browser."
      />
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <SyncData />
      </Suspense>
    </>
  );
}

const TRIGGER_LABEL: Record<SyncRun["trigger"], string> = {
  cron: "Scheduled",
  manual: "Manual",
  extension: "Extension scan",
};

function RunStatus({ run }: { run: SyncRun }) {
  const state = run.status === "success" ? "ok" : run.status === "error" ? "error" : "warn";
  const label = { success: "Success", partial: "Partial", error: "Error", running: "Running" }[run.status];
  return (
    <span className="inline-flex items-center gap-2">
      <StatusDot state={state} />
      {label}
    </span>
  );
}

async function SyncData() {
  await connection();
  const [runs, integrations] = await Promise.all([(await getReadRepo()).listSyncRuns({ limit: 60 }), getIntegrationStatus()]);
  return (
    <div className="space-y-4">
      <Panel className="p-6"><PanelHeader title="Cloud: Indeed via Apify" description="Prepared for two daily searches. Source authorization and a free Apify account are required." /><p className="mt-3 text-sm text-fog">{!integrations.apify.configured ? "Awaiting Apify token." : !integrations.apify.sourceAuthorized ? "Awaiting authorization for automated source access." : !integrations.apify.enabled ? "Collection disabled." : "Collection enabled: up to 10 offers per search."}</p><div className="mt-4"><OwnerOnly><ApifySyncControl enabled={integrations.apify.configured && integrations.apify.enabled && integrations.apify.sourceAuthorized} /></OwnerOnly></div></Panel>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel className="p-6">
          <PanelHeader
            title="Cloud: France Travail API"
            description={`Official “Offres d'emploi v2” API with OAuth2. Vercel Cron runs it twice a day, around ${scheduleLabel()} Paris time, without your computer.`}
            action={
              isFranceTravailAuthBlocked(lastRunBySource(runs).france_travail) ? (
                <Pill tone="amber">Awaiting authorization</Pill>
              ) : features.franceTravail ? (
                <Pill tone="mint">Configured</Pill>
              ) : (
                <Pill>Needs credentials</Pill>
              )
            }
          />
          <div className="mt-5">
            <OwnerOnly><RunFranceTravailButton configured={features.franceTravail} /></OwnerOnly>
          </div>
          <p className="mt-4 text-xs text-dim">
            Keywords, departments and contract types come from{" "}
            <Link href="/settings" className="text-iris hover:underline">
              Settings
            </Link>
            . New offers are scored right after each run.
          </p>
        </Panel>

        <Panel className="p-6">
          <PanelHeader
            title="Browser: Chrome extension"
            description="Welcome to the Jungle, Indeed, HelloWork and Meteojob block automated servers. The extension reads offers from pages you open yourself, only when you click Scan."
            action={<Pill tone="iris">Requires Chrome open</Pill>}
          />
          <ol className="mt-5 space-y-2 text-sm text-mist">
            <li>1. Open a search results page or an offer on one of the four sites.</li>
            <li>2. Click the Job Hunter extension icon, then “Scan this page” (or “Scan all open job tabs”).</li>
            <li>3. Check the preview and click “Send to dashboard”.</li>
          </ol>
          <p className="mt-4 text-xs text-dim">
            Install and connect the extension from{" "}
            <Link href="/settings#extension" className="text-iris hover:underline">
              Settings
            </Link>
            . It never solves CAPTCHAs or bypasses a site&apos;s protections: if a site asks you to verify, do it yourself first.
          </p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Panel className="p-6">
          <PanelHeader title="Latest status per source" />
          <div className="mt-4">
            <SyncSummary lastBySource={lastRunBySource(runs)} franceTravailConfigured={features.franceTravail} />
          </div>
          <div className="mt-6 border-t border-white/[0.08] pt-5">
            <PanelHeader title="Scoring" description={features.gemini ? "Gemini scores offers in batches of five." : "Gemini is not configured: scores use the keyword heuristic."} />
            <div className="mt-3">
              <OwnerOnly><RescoreButtons geminiConfigured={features.gemini} /></OwnerOnly>
            </div>
          </div>
        </Panel>

        <Panel className="p-6">
          <PanelHeader title="Run history" description="The last 60 collection runs, newest first." />
          {runs.length ? (
            <div className="mt-4 overflow-x-auto scroll-quiet">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs text-fog">
                  <tr className="border-b border-white/[0.08]">
                    <th className="py-2 pr-3 font-normal">When</th>
                    <th className="py-2 pr-3 font-normal">Source</th>
                    <th className="py-2 pr-3 font-normal">Trigger</th>
                    <th className="py-2 pr-3 font-normal">Status</th>
                    <th className="py-2 pr-3 text-right font-normal">Found</th>
                    <th className="py-2 pr-3 text-right font-normal">New</th>
                    <th className="py-2 text-right font-normal">Scored</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id} className="border-b border-white/[0.05] align-top">
                      <td className="py-2.5 pr-3 tabular text-mist">{formatDateTime(r.startedAt)}</td>
                      <td className="py-2.5 pr-3">
                        <SourceBadge source={r.source} />
                      </td>
                      <td className="py-2.5 pr-3 text-mist">{TRIGGER_LABEL[r.trigger]}</td>
                      <td className="py-2.5 pr-3 text-mist">
                        <RunStatus run={r} />
                        {r.message ? <p className="mt-1 max-w-[42ch] text-xs text-dim">{r.message}</p> : null}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular text-ink">{r.found}</td>
                      <td className="py-2.5 pr-3 text-right tabular text-ink">{r.inserted}</td>
                      <td className="py-2.5 text-right tabular text-ink">{r.scored}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-sm text-fog">No run yet. Start the France Travail sync or scan a page with the extension.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
