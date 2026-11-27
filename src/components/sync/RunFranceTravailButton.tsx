"use client";

import { RefreshCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { SyncRun } from "@/lib/types";

export function RunFranceTravailButton({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    setBusy(true);
    setMessage(null);
    try {
      const { run } = await api<{ run: SyncRun }>("/api/sync/france-travail", { method: "POST" });
      setMessage({
        ok: run.status !== "error",
        text:
          run.status === "error"
            ? run.message ?? "The sync failed."
            : `${run.found} offers found: ${run.inserted} new, ${run.updated} updated, ${run.scored} scored.`,
      });
      router.refresh();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button variant="primary" onClick={run} disabled={busy || !configured}>
        <RefreshCcw className={busy ? "size-4 animate-spin motion-reduce:animate-none" : "size-4"} aria-hidden />
        {busy ? "Searching France Travail…" : "Run France Travail sync now"}
      </Button>
      {!configured ? (
        <p className="text-xs text-fog">Add FRANCE_TRAVAIL_CLIENT_ID and FRANCE_TRAVAIL_CLIENT_SECRET to enable it.</p>
      ) : null}
      {message ? (
        <p role="status" className={message.ok ? "text-sm text-ok" : "text-sm text-danger"}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
