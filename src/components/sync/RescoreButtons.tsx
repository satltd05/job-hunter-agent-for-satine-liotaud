"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/client-api";

interface Summary {
  scored: number;
  remaining: boolean;
  method: string;
  reason?: string;
  errors: string[];
}

function describe(r: Summary): string {
  if (r.reason === "no_cv") return "Upload your CV first.";
  if (r.reason === "nothing_to_score") return "Every offer already has a score.";
  const base = `Scored ${r.scored} offer${r.scored === 1 ? "" : "s"}${r.method === "heuristic" ? " with the keyword heuristic" : r.method === "gemini" ? " with Gemini" : ""}.`;
  if (r.reason === "quota") return `${base} Gemini's free quota is used up for now; the rest will be scored on a later run.`;
  if (r.remaining) return `${base} More offers are waiting: run it again.`;
  return base;
}

export function RescoreButtons({ geminiConfigured }: { geminiConfigured: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(key: string, body: Record<string, unknown>) {
    setBusy(key);
    setMessage(null);
    try {
      setMessage(describe(await api<Summary>("/api/scoring/run", { method: "POST", json: body })));
      router.refresh();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => run("pending", {})} disabled={!!busy}>
          {busy === "pending" ? "Scoring…" : "Score new offers"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => run("all", { rescoreAll: true })} disabled={!!busy}>
          {busy === "all" ? "Re-scoring…" : "Re-score everything"}
        </Button>
        {geminiConfigured ? (
          <>
            <Button size="sm" variant="ghost" onClick={() => run("upgrade", { upgradeHeuristic: true })} disabled={!!busy}>
              {busy === "upgrade" ? "Upgrading…" : "Replace heuristic scores with Gemini"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => run("quick", { forceHeuristic: true })} disabled={!!busy}>
              {busy === "quick" ? "Scoring…" : "Quick score without Gemini"}
            </Button>
          </>
        ) : null}
      </div>
      {message ? (
        <p className="text-sm text-mist" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
