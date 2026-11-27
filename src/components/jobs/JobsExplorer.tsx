"use client";

import clsx from "clsx";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { JobRow } from "@/components/jobs/JobRow";
import { Button, EmptyState, ButtonLink } from "@/components/ui";
import { api } from "@/lib/client-api";
import { SOURCE_LIST } from "@/lib/sources";
import type { Job, JobSource } from "@/lib/types";

const CONTRACTS: { id: string; label: string; re: RegExp }[] = [
  { id: "cdi", label: "CDI", re: /\bcdi\b/i },
  { id: "cdd", label: "CDD", re: /\bcdd\b/i },
  { id: "alternance", label: "Alternance", re: /alternance|apprentissage|professionnalisation/i },
  { id: "stage", label: "Internship", re: /\bstage\b|internship|stagiaire/i },
  { id: "interim", label: "Temp / interim", re: /int[ée]rim|\bmis\b|temporaire/i },
  { id: "vie", label: "VIE", re: /\bv\.?i\.?e\b/i },
  { id: "freelance", label: "Freelance", re: /freelance|ind[ée]pendant|lib[ée]ral/i },
];

type StatusFilter = "active" | "shortlisted" | "unscored" | "dismissed" | "all";

export function JobsExplorer({ jobs, hasCv }: { jobs: Job[]; hasCv: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sources, setSources] = useState<Set<JobSource>>(new Set());
  const [minScore, setMinScore] = useState(0);
  const [contract, setContract] = useState("");
  const [status, setStatus] = useState<StatusFilter>("active");
  const [showSample, setShowSample] = useState(true);
  const [sort, setSort] = useState<"score" | "date">("score");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const unscored = jobs.filter((j) => j.score == null && j.status !== "dismissed").length;
  const sampleCount = jobs.filter((j) => j.isSample).length;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const contractRe = CONTRACTS.find((c) => c.id === contract)?.re;
    return jobs
      .filter((j) => {
        if (!showSample && j.isSample) return false;
        if (sources.size && !sources.has(j.source)) return false;
        if (status === "active" && j.status === "dismissed") return false;
        if (status === "shortlisted" && j.status !== "shortlisted") return false;
        if (status === "dismissed" && j.status !== "dismissed") return false;
        if (status === "unscored" && j.score != null) return false;
        if (minScore && (j.score ?? 0) < minScore) return false;
        if (contractRe && !contractRe.test(`${j.contractType ?? ""} ${j.title}`)) return false;
        if (needle) {
          const hay = `${j.title} ${j.company ?? ""} ${j.location ?? ""} ${j.description ?? ""}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === "score") {
          const d = (b.score ?? -1) - (a.score ?? -1);
          if (d) return d;
        }
        const da = a.publishedAt ?? a.collectedAt;
        const db = b.publishedAt ?? b.collectedAt;
        return db > da ? 1 : db < da ? -1 : 0;
      });
  }, [jobs, q, sources, minScore, contract, status, showSample, sort]);

  const toggleSource = (s: JobSource) =>
    setSources((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  async function scorePending() {
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<{ scored: number; reason?: string; method: string }>("/api/scoring/run", { method: "POST", json: {} });
      setMessage(
        r.reason === "quota"
          ? `Scored ${r.scored}. Gemini's free quota is used up for now; the rest will be scored on the next sync.`
          : `Scored ${r.scored} offer${r.scored === 1 ? "" : "s"}.`,
      );
      router.refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (jobs.length === 0) {
    return (
      <EmptyState
        title="No offers yet"
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/sync" variant="primary">
              Collect offers
            </ButtonLink>
            <ButtonLink href="/settings#sample-data" variant="secondary">
              Load sample data
            </ButtonLink>
          </div>
        }
      >
        Run the France Travail sync, scan a job site with the Chrome extension, or load the sample data to try the dashboard.
      </EmptyState>
    );
  }

  const selectClass =
    "h-10 rounded-xl border border-white/10 bg-white/[0.06] px-3 text-sm text-ink outline-none focus-visible:border-fit-hi/60";

  return (
    <div className="space-y-4">
      <div className="glass rounded-3xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search offers</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dim" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search title, company, city or skill"
              className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.06] pl-9 pr-3 text-sm text-ink placeholder:text-dim outline-none focus-visible:border-fit-hi/60"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <label>
              <span className="sr-only">Minimum fit score</span>
              <select value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} className={selectClass}>
                <option value={0}>Any score</option>
                {[5, 6, 7, 8, 9].map((s) => (
                  <option key={s} value={s}>
                    Score {s}+
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Contract type</span>
              <select value={contract} onChange={(e) => setContract(e.target.value)} className={selectClass}>
                <option value="">Any contract</option>
                {CONTRACTS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)} className={selectClass}>
                <option value="active">Active offers</option>
                <option value="shortlisted">Shortlisted</option>
                <option value="unscored">Not scored yet</option>
                <option value="dismissed">Dismissed</option>
                <option value="all">Everything</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Sort</span>
              <select value={sort} onChange={(e) => setSort(e.target.value as "score" | "date")} className={selectClass}>
                <option value="score">Best fit first</option>
                <option value="date">Newest first</option>
              </select>
            </label>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {SOURCE_LIST.map((s) => {
            const on = sources.has(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleSource(s.id)}
                className={clsx(
                  "inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs transition-colors",
                  on ? "border-white/25 bg-white/[0.12] text-ink" : "border-white/10 text-fog hover:text-ink",
                )}
              >
                <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden />
                {s.label}
              </button>
            );
          })}
          {sampleCount > 0 ? (
            <label className="ml-auto inline-flex items-center gap-2 text-xs text-fog">
              <input
                type="checkbox"
                checked={showSample}
                onChange={(e) => setShowSample(e.target.checked)}
                className="size-4 accent-[var(--color-amber)]"
              />
              Show sample data ({sampleCount})
            </label>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <p className="text-sm text-fog" aria-live="polite">
          Showing <span className="tabular text-ink">{filtered.length}</span> of {jobs.length} offers
        </p>
        {unscored > 0 && hasCv ? (
          <Button size="sm" variant="secondary" onClick={scorePending} disabled={busy}>
            {busy ? "Scoring…" : `Score ${unscored} pending offer${unscored === 1 ? "" : "s"}`}
          </Button>
        ) : null}
        {unscored > 0 && !hasCv ? (
          <ButtonLink href="/cv" size="sm" variant="secondary">
            Upload your CV to score {unscored} offers
          </ButtonLink>
        ) : null}
      </div>
      {message ? <p className="px-1 text-sm text-mist">{message}</p> : null}

      <div className="glass rounded-3xl p-2">
        {filtered.length ? (
          <ul className="divide-y divide-white/[0.05]">
            {filtered.map((j) => (
              <li key={j.id}>
                <JobRow job={j} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-6 text-sm text-fog">No offer matches these filters. Clear a filter to see more.</p>
        )}
      </div>
    </div>
  );
}
