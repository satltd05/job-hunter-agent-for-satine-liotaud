import Link from "next/link";
import { connection } from "next/server";
import { StatusDot } from "@/components/ui";
import { getIntegrationStatus } from "@/lib/status";

/** Compact integration checklist shown at the bottom of the navigation rail. */
export async function IntegrationHealth() {
  await connection();
  const s = await getIntegrationStatus();
  const rows: { label: string; state: "ok" | "warn" | "off"; detail: string }[] = [
    {
      label: "Storage",
      state: s.storage.kind === "supabase" ? "ok" : s.storage.persistent ? "warn" : "warn",
      detail: s.storage.kind === "supabase" ? "Supabase" : s.storage.persistent ? "Local file" : "Temporary",
    },
    { label: "France Travail", state: s.franceTravail.configured ? "warn" : "off", detail: s.franceTravail.configured ? "Credentials set" : "No credentials" },
    { label: "Apify", state: s.apify.enabled && s.apify.configured && s.apify.sourceAuthorized ? "ok" : "off", detail: !s.apify.configured ? "Token missing" : "See sync status" },
    { label: "Gemini", state: s.gemini.configured ? "ok" : "off", detail: s.gemini.configured ? "AI scoring" : "Heuristic mode" },
    {
      label: "Gmail",
      state: s.gmail.connected ? "ok" : s.gmail.configured ? "warn" : "off",
      detail: s.gmail.connected ? "Connected" : s.gmail.configured ? "Not connected" : "Not configured",
    },
  ];
  return (
    <div className="space-y-3">
      <Link href="/settings" className="glass-inset block space-y-2 rounded-2xl p-3 transition-colors hover:bg-white/[0.04]">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 text-mist">
              <StatusDot state={r.state} />
              {r.label}
            </span>
            <span className="text-fog">{r.detail}</span>
          </div>
        ))}
      </Link>
    </div>
  );
}
