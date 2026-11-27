import clsx from "clsx";
import Link from "next/link";
import { FitDial } from "@/components/FitDial";
import { ModeBadge, SourceBadge } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import type { Job } from "@/lib/types";

export function JobRow({ job, compact = false }: { job: Job; compact?: boolean }) {
  return (
    <Link
      href={`/jobs/${job.id}`}
      className={clsx(
        "group flex items-center gap-4 rounded-2xl px-3 py-3 transition-colors hover:bg-white/[0.05]",
        job.status === "dismissed" && "opacity-55",
      )}
    >
      <FitDial score={job.score} size={compact ? 40 : 46} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="truncate text-[15px] font-medium text-ink group-hover:text-white">{job.title}</h3>
          {job.status === "shortlisted" ? <span className="text-xs text-iris">Shortlisted</span> : null}
        </div>
        <p className="mt-0.5 truncate text-sm text-fog">
          {[job.company, job.location].filter(Boolean).join(", ") || "Company not specified"}
        </p>
        {!compact ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <SourceBadge source={job.source} />
            <ModeBadge mode={job.collectionMode} />
            {job.contractType ? <span className="text-xs text-fog">{job.contractType}</span> : null}
          </div>
        ) : null}
      </div>
      <div className="hidden shrink-0 text-right sm:block">
        <p className="text-xs text-fog tabular">{timeAgo(job.publishedAt ?? job.collectedAt)}</p>
        {compact ? <SourceBadge source={job.source} className="mt-1 justify-end" /> : null}
      </div>
    </Link>
  );
}
