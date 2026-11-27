import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PipelineBoard } from "@/components/applications/PipelineBoard";
import { ButtonLink, EmptyState, PageHeader, Skeleton } from "@/components/ui";
import { getReadRepo } from "@/lib/public-repo";

export const metadata: Metadata = { title: "Applications" };

export default function ApplicationsPage() {
  return (
    <>
      <PageHeader
        title="Applications"
        description="Every offer you started an application for, from first draft to final answer."
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <ApplicationsData />
      </Suspense>
    </>
  );
}

async function ApplicationsData() {
  await connection();
  const repo = (await getReadRepo());
  const [apps, jobs] = await Promise.all([repo.listApplications(), repo.listJobs({ limit: 1000 })]);
  if (apps.length === 0) {
    return (
      <EmptyState
        title="No application started yet"
        action={
          <ButtonLink href="/jobs" variant="primary">
            Browse jobs
          </ButtonLink>
        }
      >
        Open an offer and click “Start application” to generate a cover letter and CV tips.
      </EmptyState>
    );
  }
  const byId = new Map(jobs.map((j) => [j.id, j]));
  return <PipelineBoard items={apps.map((app) => ({ app, job: byId.get(app.jobId) ?? null }))} />;
}
