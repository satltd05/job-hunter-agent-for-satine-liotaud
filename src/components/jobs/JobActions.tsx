"use client";

import { Bookmark, BookmarkCheck, EyeOff, RefreshCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { JobStatus } from "@/lib/types";

export function JobActions({ jobId, status, hasCv }: { jobId: string; status: JobStatus; hasCv: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setMessage(null);
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const setStatus = (s: JobStatus) => run(s, () => api(`/api/jobs/${jobId}`, { method: "PATCH", json: { status: s } }));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {status === "shortlisted" ? (
          <Button size="sm" onClick={() => setStatus("new")} disabled={!!busy}>
            <BookmarkCheck className="size-4 text-iris" aria-hidden /> Shortlisted
          </Button>
        ) : (
          <Button size="sm" onClick={() => setStatus("shortlisted")} disabled={!!busy}>
            <Bookmark className="size-4" aria-hidden /> Shortlist
          </Button>
        )}
        {status === "dismissed" ? (
          <Button size="sm" onClick={() => setStatus("new")} disabled={!!busy}>
            Restore offer
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={() => setStatus("dismissed")} disabled={!!busy}>
            <EyeOff className="size-4" aria-hidden /> Dismiss
          </Button>
        )}
        {hasCv ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={!!busy}
            onClick={() =>
              run("score", async () => {
                const r = await api<{ warning: string | null }>(`/api/jobs/${jobId}/score`, { method: "POST" });
                if (r.warning) setMessage(r.warning);
              })
            }
          >
            <RefreshCcw className={busy === "score" ? "size-4 animate-spin" : "size-4"} aria-hidden />
            {busy === "score" ? "Scoring…" : "Re-score"}
          </Button>
        ) : null}
      </div>
      {message ? <p className="text-xs text-amber">{message}</p> : null}
    </div>
  );
}
