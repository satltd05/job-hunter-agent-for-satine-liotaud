import { isOwner } from "@/lib/viewer";
import { OwnerOnly } from "@/components/shell/AccessProvider";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { SearchPrefsForm } from "@/components/settings/SearchPrefsForm";
import { CopyField, GmailControls, LogoutButton, SampleDataControls, OwnerUnlock } from "@/components/settings/SettingsControls";
import { Panel, PanelHeader, PageHeader, Pill, Skeleton, StatusDot } from "@/components/ui";
import { getIngestToken } from "@/lib/auth";
import { getReadRepo } from "@/lib/public-repo";
import { formatDateTime } from "@/lib/format";
import { SAMPLE_COUNT } from "@/lib/sample-data";
import { getSearchPrefs } from "@/lib/settings";
import { getIntegrationStatus } from "@/lib/status";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <>
      <PageHeader title="Settings" description="Search preferences, integrations and demo data." />
      <Suspense fallback={<Skeleton className="h-[70vh]" />}>
        <SettingsData searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function IntegrationRow({
  name,
  state,
  detail,
  envVars,
  kind,
}: {
  name: string;
  state: "ok" | "warn" | "off";
  detail: string;
  envVars: string;
  kind: string;
}) {
  return (
    <li className="grid gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm text-ink">
          <StatusDot state={state} />
          {name}
          <span className="text-xs text-dim">{kind}</span>
        </p>
        <p className="mt-0.5 pl-4 text-xs text-fog">{envVars}</p>
      </div>
      <p className="pl-4 text-sm text-mist sm:pl-0 sm:text-right">{detail}</p>
    </li>
  );
}

async function SettingsData({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const owner = await isOwner();
  const sp = await searchParams;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${proto}://${host}`;

  const repo = (await getReadRepo());
  const [status, prefs, token, jobs] = await Promise.all([
    getIntegrationStatus(),
    getSearchPrefs(repo),
    owner ? getIngestToken() : Promise.resolve(null),
    repo.listJobs({ limit: 1000 }),
  ]);
  const sampleCount = jobs.filter((j) => j.isSample).length;
  const gmailFlash = typeof sp.gmail === "string" ? sp.gmail : null;
  const gmailMessage = typeof sp.message === "string" ? sp.message : null;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {!owner && status.auth.ownerModeAvailable ? <OwnerUnlock /> : null}
      <div className="space-y-4">
        <Panel className="p-6">
          <PanelHeader title="Search preferences" description="Used by the France Travail sync and by the extension's “Open my searches” button." />
          <div className="mt-5">
            <OwnerOnly><SearchPrefsForm initial={prefs} /></OwnerOnly>
          </div>
        </Panel>

        <Panel className="p-6" id="extension">
          <PanelHeader title="Chrome extension" description="Paste these two values in the extension popup, under Connection." />
          <div className="mt-5 space-y-4">
            <CopyField label="Dashboard URL" value={origin} />
            {owner && token ? <CopyField label="Extension token" value={token} secret /> : <p className="text-sm text-fog">Extension credentials are private.</p>}
            <div className="glass-inset rounded-2xl p-4 text-sm text-mist">
              <p className="font-medium text-ink">Install it once</p>
              <ol className="mt-2 space-y-1.5">
                <li>1. In Chrome, open chrome://extensions and turn on Developer mode.</li>
                <li>2. Click “Load unpacked” and select the project&apos;s extension folder.</li>
                <li>3. Pin the Job Hunter icon, open it, and paste the URL and token above.</li>
              </ol>
              {token === "local-dev" ? (
                <p className="mt-3 text-xs text-amber">
                  Local mode token. Set APP_PASSWORD (or INGEST_TOKEN) before deploying so only your extension can send offers.
                </p>
              ) : null}
            </div>
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel className="p-6" id="gmail">
          <PanelHeader
            title="Gmail"
            description="Used to create application drafts. Sending always needs your approval in a review dialog."
            action={status.gmail.connected ? <Pill tone="ok">Connected</Pill> : null}
          />
          <div className="mt-4 space-y-3 text-sm">
            {gmailFlash === "connected" ? <p className="text-ok">Gmail connected.</p> : null}
            {gmailFlash === "error" ? <p className="text-danger">Gmail connection failed: {gmailMessage}</p> : null}
            {gmailFlash === "not_configured" ? <p className="text-amber">Gmail is not configured on the server yet.</p> : null}
            {status.gmail.connected ? (
              <p className="text-mist">
                Connected as <span className="text-ink">{status.gmail.email ?? "your Google account"}</span> since{" "}
                {formatDateTime(status.gmail.connectedAt)}.
              </p>
            ) : status.gmail.configured ? (
              <p className="text-mist">Connect your Google account to save application emails as Gmail drafts.</p>
            ) : (
              <p className="text-mist">
                Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (Google Cloud OAuth client, Gmail API enabled) to turn this on. Redirect
                URI to register:
                <span className="mt-1 block break-all text-ink">{origin}/api/gmail/callback</span>
              </p>
            )}
            <OwnerOnly><GmailControls configured={status.gmail.configured} connected={status.gmail.connected} /></OwnerOnly>
          </div>
        </Panel>

        <Panel className="p-6" id="sample-data">
          <PanelHeader
            title="Sample data"
            description={`${SAMPLE_COUNT} fictional offers for demonstrations. They are labelled “Sample data” everywhere, have no real link and cannot be emailed.`}
          />
          <div className="mt-4">
            <OwnerOnly><SampleDataControls sampleCount={sampleCount} /></OwnerOnly>
          </div>
        </Panel>

        <Panel className="p-6">
          <PanelHeader title="Integrations" description="What is connected, and the environment variables each one needs." />
          <ul className="mt-3 divide-y divide-white/[0.06]">
            <IntegrationRow
              name="Database"
              kind="Supabase"
              state={status.storage.kind === "supabase" ? "ok" : "warn"}
              detail={status.storage.kind === "supabase" ? "Supabase" : status.storage.persistent ? "Local JSON file" : "Temporary (/tmp)"}
              envVars="SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY"
            />
            <IntegrationRow
              name="France Travail"
              kind="Official API, OAuth2"
              state={status.franceTravail.configured ? "ok" : "off"}
              detail={status.franceTravail.configured ? "Credentials set" : "Not configured"}
              envVars="FRANCE_TRAVAIL_CLIENT_ID, FRANCE_TRAVAIL_CLIENT_SECRET"
            />
            <IntegrationRow
              name="Gemini"
              kind="Google AI"
              state={status.gemini.configured ? "ok" : "off"}
              detail={status.gemini.configured ? `${status.gemini.scoringModel}, ${status.gemini.writingModel}` : "Heuristic fallback"}
              envVars="GEMINI_API_KEY (optional: GEMINI_MODEL, GEMINI_WRITING_MODEL)"
            />
            <IntegrationRow
              name="Gmail"
              kind="Google OAuth"
              state={status.gmail.connected ? "ok" : status.gmail.configured ? "warn" : "off"}
              detail={status.gmail.connected ? "Connected" : status.gmail.configured ? "Ready to connect" : "Not configured"}
              envVars="GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET"
            />
            <IntegrationRow
              name="Scheduled sync"
              kind="Vercel Cron"
              state={status.cron.secretConfigured ? "ok" : status.deployed ? "warn" : "off"}
              detail={status.cron.secretConfigured ? "Secret set" : status.deployed ? "CRON_SECRET missing" : "Runs on Vercel only"}
              envVars="CRON_SECRET"
            />
            <IntegrationRow
              name="Owner workspace"
              kind="Access"
              state={status.auth.ownerModeAvailable ? "ok" : "warn"}
              detail={status.auth.ownerModeAvailable ? "Private actions protected; public browsing open" : "Private actions disabled"}
              envVars="APP_PASSWORD (optional: SESSION_SECRET, INGEST_TOKEN)"
            />
          </ul>
          {owner ? (
            <div className="mt-4">
              <LogoutButton />
            </div>
          ) : null}
        </Panel>
      </div>
    </div>
  );
}
