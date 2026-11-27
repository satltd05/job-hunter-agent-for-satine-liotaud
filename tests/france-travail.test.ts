import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildSearchParams,
  fetchAllOffers,
  FranceTravailError,
  getAccessToken,
  mapOffer,
  resetTokenCache,
  type FtOffer,
} from "@/lib/france-travail";
import { DEFAULT_PREFS } from "@/lib/settings";

const creds = {
  clientId: "PAR_test",
  clientSecret: "secret",
  scope: "api_offresdemploiv2 o2dsoffre",
  tokenUrl: "https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire",
  apiBase: "https://api.francetravail.io/partenaire/offresdemploi/v2",
};

const offer: FtOffer = {
  id: "201ABCD",
  intitule: "Chargé de marketing H/F",
  description: "Vous gérez les campagnes digitales.",
  dateCreation: "2026-11-26T09:00:00.000Z",
  lieuTravail: { libelle: "75 - Paris 11e" },
  entreprise: { nom: "ACME" },
  typeContrat: "CDI",
  typeContratLibelle: "Contrat à durée indéterminée",
  salaire: { libelle: "Annuel de 38000 à 42000 Euros" },
  competences: [{ libelle: "Réaliser un plan marketing" }, { libelle: "Google Analytics" }],
  langues: [{ libelle: "Anglais" }],
  contact: { courriel: "Pour postuler, envoyez votre CV à recrutement@acme.fr" },
  origineOffre: { urlOrigine: "https://candidat.francetravail.fr/offres/recherche/detail/201ABCD" },
  alternance: false,
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  resetTokenCache();
});

describe("France Travail client", () => {
  it("requests a client-credentials token with the right scope", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { access_token: "tok", expires_in: 1499 }));
    expect(await getAccessToken(creds, fetchMock)).toBe("tok");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(creds.tokenUrl);
    const body = new URLSearchParams(init.body as URLSearchParams);
    expect(body.get("grant_type")).toBe("client_credentials");
    expect(body.get("scope")).toBe("api_offresdemploiv2 o2dsoffre");
    // cached on second call
    await getAccessToken(creds, fetchMock);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports authentication failures clearly", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("invalid_client", { status: 401 }));
    await expect(getAccessToken(creds, fetchMock)).rejects.toBeInstanceOf(FranceTravailError);
  });

  it("builds search parameters from preferences", () => {
    const p = buildSearchParams({ ...DEFAULT_PREFS, departements: "75, 92", contractTypes: ["CDI", "CDD"], maxResultsPerKeyword: 20 }, "marketing");
    expect(p.get("motsCles")).toBe("marketing");
    expect(p.get("departement")).toBe("75,92");
    expect(p.get("typeContrat")).toBe("CDI,CDD");
    expect(p.get("range")).toBe("0-19");
    expect(p.get("publieeDepuis")).toBe("3");
    expect(p.get("sort")).toBe("1");
  });

  it("maps an offer to a job, enriching the description", () => {
    const j = mapOffer(offer);
    expect(j).toMatchObject({
      source: "france_travail",
      collectionMode: "cloud_api",
      externalId: "201ABCD",
      title: "Chargé de marketing H/F",
      company: "ACME",
      location: "75 - Paris 11e",
      contractType: "Contrat à durée indéterminée",
      salary: "Annuel de 38000 à 42000 Euros",
      contactEmail: "recrutement@acme.fr",
      isSample: false,
    });
    expect(j.description).toContain("Compétences : Réaliser un plan marketing ; Google Analytics");
    expect(j.description).toContain("Langues : Anglais");
  });

  it("fetches every keyword, handles 206/204 and de-duplicates", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith(creds.tokenUrl)) return json(200, { access_token: "tok", expires_in: 1499 });
      if (url.includes("motsCles=marketing")) return json(206, { resultats: [offer, { ...offer, id: "201EFGH" }] });
      if (url.includes("motsCles=business")) return json(200, { resultats: [offer] });
      return new Response(null, { status: 204 });
    });
    const r = await fetchAllOffers(creds, { ...DEFAULT_PREFS, keywords: ["marketing", "business developer", "rare"] }, fetchMock as unknown as typeof fetch);
    expect(r.errors).toEqual([]);
    expect(r.jobs.map((j) => j.externalId).sort()).toEqual(["201ABCD", "201EFGH"]);
    const searchCall = fetchMock.mock.calls.find(([u]) => String(u).includes("/offres/search"))!;
    expect(String(searchCall[0])).toContain("https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search?");
  });

  it("collects per-keyword errors without failing the whole run", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith(creds.tokenUrl)) return json(200, { access_token: "tok" });
      if (url.includes("motsCles=bad")) return new Response("Paramètre invalide", { status: 400 });
      return json(200, { resultats: [offer] });
    });
    const r = await fetchAllOffers(creds, { ...DEFAULT_PREFS, keywords: ["bad", "marketing"] }, fetchMock as unknown as typeof fetch);
    expect(r.jobs).toHaveLength(1);
    expect(r.errors[0]).toMatch(/400/);
  });
});
