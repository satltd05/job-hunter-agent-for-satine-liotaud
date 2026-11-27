import { OwnerOnly } from "@/components/shell/AccessProvider";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CvUpload } from "@/components/cv/CvUpload";
import { RescoreButtons } from "@/components/sync/RescoreButtons";
import { MethodBadge, Panel, PanelHeader, PageHeader, Pill, Skeleton } from "@/components/ui";
import { features } from "@/lib/config";
import { formatDateTime } from "@/lib/format";
import { loadCv } from "@/lib/queries";

export const metadata: Metadata = { title: "My CV" };

export default function CvPage() {
  return (
    <>
      <PageHeader
        title="My CV"
        description="Every offer is scored against this CV, and cover letters are written from it. Upload a new version whenever you update it."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <CvData />
      </Suspense>
    </>
  );
}

function Chips({ items, tone }: { items: string[]; tone?: "mint" | "iris" }) {
  if (!items.length) return <span className="text-sm text-dim">Not detected</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((s) => (
        <Pill key={s} tone={tone}>
          {s}
        </Pill>
      ))}
    </div>
  );
}

async function CvData() {
  const cv = await loadCv();
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <Panel className="p-6">
        <PanelHeader title={cv ? "Replace your CV" : "Upload your CV"} />
        <div className="mt-4">
          <OwnerOnly><CvUpload hasCv={Boolean(cv)} /></OwnerOnly>
        </div>
        {cv ? (
          <div className="mt-6 border-t border-white/[0.08] pt-5">
            <PanelHeader
              title="Scores"
              description="Re-score every offer after editing your CV or when Gemini becomes available."
            />
            <div className="mt-3">
              <OwnerOnly><RescoreButtons geminiConfigured={features.gemini} /></OwnerOnly>
            </div>
          </div>
        ) : null}
      </Panel>

      <Panel className="p-6">
        {cv ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
                  {cv.profile.fullName ?? "Your profile"}
                </h2>
                {cv.profile.headline ? <p className="mt-1 text-mist">{cv.profile.headline}</p> : null}
              </div>
              <MethodBadge method={cv.method} />
            </div>
            {cv.profile.summary ? <p className="max-w-prose text-sm leading-relaxed text-mist">{cv.profile.summary}</p> : null}
            <dl className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="mb-2 text-xs text-fog">Skills</dt>
                <dd>
                  <Chips items={cv.profile.skills} tone="mint" />
                </dd>
              </div>
              <div>
                <dt className="mb-2 text-xs text-fog">Tools</dt>
                <dd>
                  <Chips items={cv.profile.tools} />
                </dd>
              </div>
              <div>
                <dt className="mb-2 text-xs text-fog">Languages</dt>
                <dd>
                  <Chips items={cv.profile.languages} />
                </dd>
              </div>
              <div>
                <dt className="mb-2 text-xs text-fog">Roles you are a credible fit for</dt>
                <dd>
                  <Chips items={cv.profile.targetRoles} tone="iris" />
                </dd>
              </div>
              <div>
                <dt className="mb-2 text-xs text-fog">Experience</dt>
                <dd className="text-sm text-ink">
                  {cv.profile.experienceYears != null ? `About ${cv.profile.experienceYears} year(s)` : "Not detected"}
                </dd>
              </div>
            </dl>
            {cv.profile.experiences.length ? (
              <div>
                <p className="mb-2 text-xs text-fog">Experience detected</p>
                <ul className="space-y-1.5">
                  {cv.profile.experiences.slice(0, 6).map((e, i) => (
                    <li key={i} className="text-sm text-mist">
                      <span className="text-ink">{e.title}</span>
                      {e.company ? `, ${e.company}` : ""}
                      {e.period ? <span className="text-dim"> ({e.period})</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {cv.profile.education.length ? (
              <div>
                <p className="mb-2 text-xs text-fog">Education</p>
                <ul className="space-y-1 text-sm text-mist">
                  {cv.profile.education.slice(0, 4).map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="border-t border-white/[0.08] pt-4 text-xs text-dim">
              {cv.fileName}, {Math.round(cv.fileSize / 1024)} KB, uploaded {formatDateTime(cv.uploadedAt)}.{" "}
              {cv.method === "heuristic"
                ? "Profile extracted with the keyword heuristic because Gemini is not configured."
                : "Profile extracted by Gemini."}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-ink">No CV yet</h2>
            <p className="max-w-prose text-sm text-fog">
              Once uploaded, this panel shows what was understood from your CV: skills, tools, languages and the roles you
              can credibly target. Scoring starts right after.
            </p>
          </div>
        )}
      </Panel>
    </div>
  );
}
