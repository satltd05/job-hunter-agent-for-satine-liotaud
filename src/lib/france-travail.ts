/**
 * France Travail "Offres d'emploi v2" API client.
 * OAuth2 client-credentials flow → Bearer token → /offres/search.
 * Docs: https://francetravail.io/data/api/offres-emploi
 */
import type { JobInput, SearchPrefs } from "./types";

export interface FranceTravailCredentials {
  clientId: string;
  clientSecret: string;
  scope: string;
  tokenUrl: string;
  apiBase: string;
}

export class FranceTravailError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "FranceTravailError";
  }
}

/** Subset of the offer resource that we use. */
export interface FtOffer {
  id: string;
  intitule: string;
  description?: string;
  dateCreation?: string;
  dateActualisation?: string;
  lieuTravail?: { libelle?: string; codePostal?: string; commune?: string };
  entreprise?: { nom?: string };
  typeContrat?: string;
  typeContratLibelle?: string;
  natureContrat?: string;
  dureeTravailLibelle?: string;
  experienceLibelle?: string;
  salaire?: { libelle?: string; commentaire?: string };
  competences?: { libelle?: string; exigence?: string }[];
  qualitesProfessionnelles?: { libelle?: string }[];
  formations?: { niveauLibelle?: string; domaineLibelle?: string }[];
  langues?: { libelle?: string }[];
  contact?: { courriel?: string; urlPostulation?: string; nom?: string };
  origineOffre?: { urlOrigine?: string };
  alternance?: boolean;
}

type FetchLike = typeof fetch;

let cachedToken: { value: string; expiresAt: number; key: string } | null = null;

export function resetTokenCache() {
  cachedToken = null;
}

export async function getAccessToken(creds: FranceTravailCredentials, fetchImpl: FetchLike = fetch): Promise<string> {
  const key = `${creds.clientId}:${creds.scope}`;
  if (cachedToken && cachedToken.key === key && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.value;
  }
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    scope: creds.scope,
  });
  const res = await fetchImpl(creds.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new FranceTravailError(
      `France Travail authentication failed (${res.status}). Check FRANCE_TRAVAIL_CLIENT_ID/SECRET and that the "Offres d'emploi v2" API is enabled for your application. ${detail.slice(0, 200)}`,
      res.status,
    );
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new FranceTravailError("France Travail returned no access_token");
  cachedToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 1400) * 1000, key };
  return json.access_token;
}

export function buildSearchParams(prefs: SearchPrefs, keyword: string): URLSearchParams {
  const max = Math.max(1, Math.min(150, prefs.maxResultsPerKeyword || 50));
  const p = new URLSearchParams({
    motsCles: keyword,
    range: `0-${max - 1}`,
    sort: "1", // most recent first
    publieeDepuis: String(prefs.publishedSinceDays ?? 3),
  });
  const deps = prefs.departements
    .split(/[,\s]+/)
    .map((d) => d.trim())
    .filter(Boolean)
    .slice(0, 5);
  if (deps.length) p.set("departement", deps.join(","));
  if (prefs.contractTypes.length) p.set("typeContrat", prefs.contractTypes.join(","));
  return p;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function searchOffers(
  creds: FranceTravailCredentials,
  prefs: SearchPrefs,
  keyword: string,
  fetchImpl: FetchLike = fetch,
): Promise<FtOffer[]> {
  const token = await getAccessToken(creds, fetchImpl);
  const url = `${creds.apiBase}/offres/search?${buildSearchParams(prefs, keyword)}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (res.status === 204) return [];
    if (res.status === 429) {
      await sleep(1000 * (attempt + 1));
      continue;
    }
    if (res.ok) {
      const json = (await res.json()) as { resultats?: FtOffer[] };
      return json.resultats ?? [];
    }
    const detail = await res.text().catch(() => "");
    throw new FranceTravailError(`France Travail search failed (${res.status}) for "${keyword}": ${detail.slice(0, 200)}`, res.status);
  }
  throw new FranceTravailError(`France Travail rate limit reached for "${keyword}"`, 429);
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

export function mapOffer(o: FtOffer): JobInput {
  const extras: string[] = [];
  const comp = (o.competences ?? []).map((c) => c.libelle).filter(Boolean);
  if (comp.length) extras.push(`Compétences : ${comp.join(" ; ")}`);
  const quals = (o.qualitesProfessionnelles ?? []).map((q) => q.libelle).filter(Boolean);
  if (quals.length) extras.push(`Qualités professionnelles : ${quals.join(" ; ")}`);
  const forms = (o.formations ?? []).map((f) => [f.niveauLibelle, f.domaineLibelle].filter(Boolean).join(" – ")).filter(Boolean);
  if (forms.length) extras.push(`Formation : ${forms.join(" ; ")}`);
  const langs = (o.langues ?? []).map((l) => l.libelle).filter(Boolean);
  if (langs.length) extras.push(`Langues : ${langs.join(" ; ")}`);
  if (o.experienceLibelle) extras.push(`Expérience : ${o.experienceLibelle}`);
  if (o.dureeTravailLibelle) extras.push(`Durée du travail : ${o.dureeTravailLibelle}`);

  const description = [o.description?.trim(), extras.join("\n")].filter(Boolean).join("\n\n") || null;
  const email = o.contact?.courriel?.match(EMAIL_RE)?.[0] ?? null;
  const remote = description && /t[ée]l[ée]travail|remote|full remote|hybride/i.test(description) ? "Télétravail mentionné" : null;

  return {
    source: "france_travail",
    collectionMode: "cloud_api",
    externalId: o.id,
    url: o.origineOffre?.urlOrigine || `https://candidat.francetravail.fr/offres/recherche/detail/${encodeURIComponent(o.id)}`,
    title: o.intitule?.trim() || "Offre sans titre",
    company: o.entreprise?.nom?.trim() || null,
    location: o.lieuTravail?.libelle?.trim() || null,
    contractType: [o.typeContratLibelle || o.typeContrat, o.alternance ? "Alternance" : null].filter(Boolean).join(" · ") || null,
    salary: o.salaire?.libelle || o.salaire?.commentaire || null,
    remote,
    description,
    contactEmail: email,
    publishedAt: o.dateCreation ?? null,
    isSample: false,
  };
}

/** Run every keyword search and return de-duplicated job inputs. */
export async function fetchAllOffers(
  creds: FranceTravailCredentials,
  prefs: SearchPrefs,
  fetchImpl: FetchLike = fetch,
): Promise<{ jobs: JobInput[]; errors: string[] }> {
  const keywords = prefs.keywords.map((k) => k.trim()).filter(Boolean).slice(0, 5);
  const seen = new Map<string, JobInput>();
  const errors: string[] = [];
  for (const kw of keywords) {
    try {
      const offers = await searchOffers(creds, prefs, kw, fetchImpl);
      for (const o of offers) if (o?.id && !seen.has(o.id)) seen.set(o.id, mapOffer(o));
    } catch (err) {
      errors.push((err as Error).message);
      if (err instanceof FranceTravailError && err.status === 401) break;
    }
    await sleep(150);
  }
  return { jobs: [...seen.values()], errors };
}
