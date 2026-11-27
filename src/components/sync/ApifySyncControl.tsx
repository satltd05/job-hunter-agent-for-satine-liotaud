"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { SyncRun } from "@/lib/types";

export function ApifySyncControl({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  return <div className="space-y-2"><Button disabled={!enabled || busy} onClick={async () => {
    setBusy(true); setMessage(null);
    try {
      const result = await api<{ skipped: boolean; reason: string | null; run: SyncRun | null }>("/api/sync/apify", { method: "POST" });
      setMessage(result.reason ?? result.run?.message ?? "Collection completed.");
      router.refresh();
    } catch (err) { setMessage((err as Error).message); }
    finally { setBusy(false); }
  }}>{busy ? "Searching Indeed…" : "Run Apify search"}</Button>
  {message ? <p role="status" className="text-sm text-mist">{message}</p> : null}</div>;
}
