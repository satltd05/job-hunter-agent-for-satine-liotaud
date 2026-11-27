import { z } from "zod";
import type { Repo } from "./db/repo";
import type { SearchPrefs } from "./types";

export const SEARCH_PREFS_KEY = "search_prefs";
export const GMAIL_TOKENS_KEY = "gmail_tokens";

export const DEFAULT_PREFS: SearchPrefs = {
  keywords: ["marketing", "business developer"],
  locationLabel: "Paris",
  departements: "75,92",
  contractTypes: [],
  publishedSinceDays: 3,
  maxResultsPerKeyword: 50,
};

export const searchPrefsSchema = z.object({
  keywords: z
    .array(z.string().trim().min(2).max(60))
    .min(1, "Add at least one keyword")
    .max(5, "Maximum 5 keywords"),
  locationLabel: z.string().trim().max(80).default(""),
  departements: z
    .string()
    .trim()
    .regex(/^(\s*(\d{2,3}|2A|2B)\s*(,\s*(\d{2,3}|2A|2B)\s*)*)?$/i, "Use department codes like 75,92,69")
    .default(""),
  contractTypes: z.array(z.enum(["CDI", "CDD", "MIS", "SAI", "LIB", "FRA", "CCE", "DIN", "TTI", "DDI"])).default([]),
  publishedSinceDays: z.union([z.literal(1), z.literal(3), z.literal(7), z.literal(14), z.literal(31)]).default(3),
  maxResultsPerKeyword: z.coerce.number().int().min(5).max(150).default(50),
});

export async function getSearchPrefs(repo: Repo): Promise<SearchPrefs> {
  const stored = await repo.getSetting<Partial<SearchPrefs>>(SEARCH_PREFS_KEY);
  return { ...DEFAULT_PREFS, ...(stored ?? {}) };
}

export const FT_CONTRACT_LABELS: Record<string, string> = {
  CDI: "CDI",
  CDD: "CDD",
  MIS: "Intérim",
  SAI: "Saisonnier",
  LIB: "Libéral",
  FRA: "Franchise",
  CCE: "Profession commerciale",
  DIN: "CDI intérimaire",
  TTI: "Contrat travail temporaire insertion",
  DDI: "CDD insertion",
};
