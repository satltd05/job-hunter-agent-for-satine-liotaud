import { isOwner } from "./viewer";
import "server-only";
import { config, features } from "./config";
import { getRepo } from "./db";
import { getGmailConnection } from "./gmail";

export interface IntegrationStatus {
  ownerName: string;
  storage: { kind: "supabase" | "file"; persistent: boolean };
  gemini: { configured: boolean; scoringModel: string; writingModel: string };
  franceTravail: { configured: boolean };
  apify: { configured: boolean; enabled: boolean; sourceAuthorized: boolean };
  gmail: { configured: boolean; connected: boolean; email: string | null; connectedAt: string | null };
  auth: { ownerModeAvailable: boolean };
  cron: { secretConfigured: boolean };
  deployed: boolean;
}

export async function getIntegrationStatus(): Promise<IntegrationStatus> {
  const repo = getRepo();
  let gmail = null;
  try {
    gmail = await isOwner() ? await getGmailConnection() : null;
  } catch {
    gmail = null;
  }
  return {
    ownerName: config.ownerName,
    storage: { kind: repo.kind, persistent: repo.persistent },
    gemini: {
      configured: features.gemini,
      scoringModel: config.gemini.scoringModel,
      writingModel: config.gemini.writingModel,
    },
    franceTravail: { configured: features.franceTravail },
    apify: { configured: Boolean(config.apify.apiToken), enabled: config.apify.enabled, sourceAuthorized: config.apify.sourceAuthorized },
    gmail: {
      configured: features.gmail,
      connected: Boolean(gmail),
      email: gmail?.email ?? null,
      connectedAt: gmail?.connectedAt ?? null,
    },
    auth: { ownerModeAvailable: features.ownerMode },
    cron: { secretConfigured: Boolean(config.cronSecret) },
    deployed: config.isDeployed,
  };
}
