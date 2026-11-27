"use client";

import { Check, Copy, Eye, EyeOff, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonStyles } from "@/components/ui";
import { api } from "@/lib/client-api";

export function CopyField({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(!secret);
  return (
    <div className="space-y-1">
      <span className="text-xs text-fog">{label}</span>
      <div className="flex gap-2">
        <input
          readOnly
          value={shown ? value : "•".repeat(Math.min(32, value.length))}
          aria-label={label}
          className="h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-ink"
        />
        {secret ? (
          <Button type="button" size="md" variant="ghost" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide" : "Show"}>
            {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </Button>
        ) : null}
        <Button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check className="size-4 text-ok" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

export function SampleDataControls({ sampleCount }: { sampleCount: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(method: "POST" | "DELETE") {
    setBusy(method);
    setMessage(null);
    try {
      const r = await api<{ inserted?: number; deleted?: number }>("/api/sample", { method });
      setMessage(
        method === "POST"
          ? `${r.inserted ?? 0} sample offers added (already present ones were kept).`
          : `${r.deleted ?? 0} sample offers removed.`,
      );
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
        <Button onClick={() => run("POST")} disabled={!!busy}>
          {busy === "POST" ? "Loading…" : "Load sample data"}
        </Button>
        <Button variant="danger" onClick={() => run("DELETE")} disabled={!!busy || sampleCount === 0}>
          {busy === "DELETE" ? "Removing…" : `Remove sample data (${sampleCount})`}
        </Button>
      </div>
      {message ? (
        <p role="status" className="text-sm text-mist">
          {message}
        </p>
      ) : null}
    </div>
  );
}

export function GmailControls({ configured, connected }: { configured: boolean; connected: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!configured) return null;
  if (!connected) {
    return (
      <a href="/api/gmail/connect" className={buttonStyles("primary")}>
        Connect Gmail
      </a>
    );
  }
  return (
    <Button
      variant="ghost"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api("/api/gmail/disconnect", { method: "POST" });
          router.refresh();
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Disconnecting…" : "Disconnect Gmail"}
    </Button>
  );
}

export function LogoutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      onClick={async () => {
        await api("/api/owner/leave", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
    >
      <LogOut className="size-4" aria-hidden /> Sign out
    </Button>
  );
}

export function OwnerUnlock() {
 const router=useRouter(); const [key,setKey]=useState(''); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
 return <details className="glass rounded-2xl p-4 xl:col-span-2"><summary className="cursor-pointer text-sm text-fog">Owner workspace</summary><form className="mt-3 flex flex-wrap gap-2" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await api('/api/owner/unlock',{method:'POST',json:{key}});setKey('');router.refresh();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>
 <input aria-label="Owner access key" type="password" autoComplete="current-password" value={key} onChange={e=>setKey(e.target.value)} required maxLength={200} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm"/>
 <Button type="submit" disabled={busy || !key}>{busy?'Opening...':'Open private workspace'}</Button>{error?<p role="alert" className="text-sm text-danger">{error}</p>:null}</form></details>;
}
