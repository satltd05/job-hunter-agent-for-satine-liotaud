import "server-only";

/**
 * Central place for environment variables and feature flags.
 * Every integration is optional: when its credentials are missing the
 * dashboard shows it as "not configured" and falls back to a clearly
 * labelled local behaviour (heuristic scoring, template letters, file storage).
 */

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export const config = {
  ownerName: env("OWNER_NAME") ?? "Satine Liotaud",

  /** True when running on Vercel (preview or production). */
  isDeployed: Boolean(env("VERCEL")),

  auth: {
    ownerKey: env("OWNER_KEY") ?? env("APP_PASSWORD"),
    sessionSecret: env("SESSION_SECRET"),
  },

  cronSecret: env("CRON_SECRET"),
  ingestToken: env("INGEST_TOKEN"),

  apify: {
    apiToken: env("APIFY_API_TOKEN"),
    actorId: "misceres~indeed-scraper",
    enabled: env("APIFY_ENABLED") === "true",
    sourceAuthorized: env("APIFY_INDEED_AUTHORIZED") === "true",
  },

  supabase: {
    url: env("SUPABASE_URL") ?? env("NEXT_PUBLIC_SUPABASE_URL"),
    serviceRoleKey: env("SUPABASE_SERVICE_ROLE_KEY") ?? env("SUPABASE_SECRET_KEY"),
  },

  franceTravail: {
    clientId: env("FRANCE_TRAVAIL_CLIENT_ID"),
    clientSecret: env("FRANCE_TRAVAIL_CLIENT_SECRET"),
    scope: env("FRANCE_TRAVAIL_SCOPE") ?? "api_offresdemploiv2 o2dsoffre",
    tokenUrl:
      env("FRANCE_TRAVAIL_TOKEN_URL") ??
      "https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire",
    apiBase: env("FRANCE_TRAVAIL_API_BASE") ?? "https://api.francetravail.io/partenaire/offresdemploi/v2",
  },

  gemini: {
    apiKey: env("GEMINI_API_KEY") ?? env("GOOGLE_API_KEY"),
    /** Fast, free-tier friendly model used for batch scoring and CV parsing. */
    scoringModel: env("GEMINI_MODEL") ?? "gemini-3.5-flash-lite",
    /** Higher quality model for cover letters (falls back to scoringModel on error). */
    writingModel: env("GEMINI_WRITING_MODEL") ?? "gemini-3.6-flash",
  },

  google: {
    clientId: env("GOOGLE_CLIENT_ID"),
    clientSecret: env("GOOGLE_CLIENT_SECRET"),
    redirectUri: env("GOOGLE_REDIRECT_URI"),
  },

  localDbPath: env("LOCAL_DB_PATH"),
};

export const features = {
  supabase: Boolean(config.supabase.url && config.supabase.serviceRoleKey),
  franceTravail: Boolean(config.franceTravail.clientId && config.franceTravail.clientSecret),
  gemini: Boolean(config.gemini.apiKey),
  gmail: Boolean(config.google.clientId && config.google.clientSecret),
  /** Owner mode can be unlocked with the private owner link. */
  ownerMode: Boolean(config.auth.ownerKey),
};
