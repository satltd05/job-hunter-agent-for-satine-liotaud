// Formatting helpers shared by server and client components.
import { CRON_SCHEDULE_UTC_HOURS } from "./sources";

const TZ = "Europe/Paris";

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function timeAgo(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "never";
  const d = new Date(iso);
  const diff = now.getTime() - d.getTime();
  if (Number.isNaN(diff)) return "—";
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(iso);
}

/** Next scheduled cloud run (Vercel Cron, UTC hours from vercel.json). */
export function nextCloudRun(now: Date = new Date()): Date {
  const candidates: Date[] = [];
  for (let dayOffset = 0; dayOffset <= 1; dayOffset++) {
    for (const h of CRON_SCHEDULE_UTC_HOURS) {
      const d = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset, h, 0, 0),
      );
      if (d.getTime() > now.getTime()) candidates.push(d);
    }
  }
  return candidates.sort((a, b) => a.getTime() - b.getTime())[0];
}

export function scheduleLabel(): string {
  return CRON_SCHEDULE_UTC_HOURS.map((h) => {
    const d = new Date();
    d.setUTCHours(h, 0, 0, 0);
    return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(d);
  }).join(" & ");
}

export function scoreTone(score: number | null): "high" | "mid" | "low" | "none" {
  if (score == null) return "none";
  if (score >= 8) return "high";
  if (score >= 5) return "mid";
  return "low";
}

export function truncate(text: string | null | undefined, max: number): string {
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
