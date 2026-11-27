import "server-only";
import { config, features } from "./config";
import { getRepo } from "./db";
import { getGmailConnection } from "./gmail";

export interface IntegrationStatus {
  ownerName: string;
  storage: { kind: "supabase" | "file"; persistent: boolean };
  gemini: { configured: boolean; scoringModel: string; writingModel: string };
  franceTravail: { configured: boolean };
  gmail: { configured: boolean; connected: boolean; email: string | null; connectedAt: string | null };
  auth: { protected: boolean; locked: boolean };
  cron: { secretConfigured: boolean };
  deployed: boolean;
}

export async function getIntegrationStatus(): Promise<IntegrationStatus> {
  const repo = getRepo();
  let gmail = null;
  try {
    gmail = await getGmailConnection();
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
    gmail: {
      configured: features.gmail,
      connected: Boolean(gmail),
      email: gmail?.email ?? null,
      connectedAt: gmail?.connectedAt ?? null,
    },
    auth: { protected: features.passwordProtected, locked: features.locked },
    cron: { secretConfigured: Boolean(config.cronSecret) },
    deployed: config.isDeployed,
  };
}
