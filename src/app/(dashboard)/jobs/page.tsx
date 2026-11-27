import type { Metadata } from "next";
import { Suspense } from "react";
import { JobsExplorer } from "@/components/jobs/JobsExplorer";
import { PageHeader, Skeleton } from "@/components/ui";
import { loadCv, loadJobs } from "@/lib/queries";

export const metadata: Metadata = { title: "Jobs" };

export default function JobsPage() {
  return (
    <>
      <PageHeader
        title="Jobs"
        description="Every collected offer with its fit score. Filter by source, contract or score, then open an offer to prepare your application."
      />
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <JobsData />
      </Suspense>
    </>
  );
}

async function JobsData() {
  const [jobs, cv] = await Promise.all([loadJobs(), loadCv()]);
  return <JobsExplorer jobs={jobs} hasCv={Boolean(cv)} />;
}
