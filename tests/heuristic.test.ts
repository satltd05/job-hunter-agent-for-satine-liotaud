import { describe, expect, it } from "vitest";
import { extractSkills, heuristicCvSuggestions, heuristicProfile, heuristicScore, templateLetter } from "@/lib/heuristic";

const CV = `Camille Martin
Étudiante en Master Marketing – ESCE International Business School
Alternance Chargée de marketing digital chez Maison X (2025-2026) : campagnes Google Ads, SEO, réseaux sociaux, reporting Excel et Google Analytics.
Stage Business Developer (2024) : prospection B2B, CRM HubSpot, négociation.
Langues : anglais courant (TOEIC 950), espagnol.
Outils : Canva, Power BI, Pack Office.`;

describe("heuristic skills", () => {
  it("detects canonical skills regardless of accents and case", () => {
    const skills = extractSkills(CV);
    expect(skills).toEqual(expect.arrayContaining(["Digital marketing", "SEO", "SEA", "Social media", "CRM", "Excel", "English", "Spanish"]));
  });

  it("does not match substrings inside other words", () => {
    expect(extractSkills("Nous cherchons un profil seasoned")).not.toContain("SEA");
  });

  it("never uses a contact line as the headline", () => {
    const p = heuristicProfile("Camille Martin\nParis - camille.martin@example.com - 06 12 34 56 78\nChargée de marketing digital en alternance\nEXPÉRIENCE");
    expect(p.headline).toBe("Chargée de marketing digital en alternance");
    const t = templateLetter({ title: "X", company: "Y", location: null }, p, [], "fr", "Satine Liotaud");
    expect(t.coverLetter).toContain("Actuellement chargée de marketing digital en alternance, je souhaite");
  });

  it("builds a profile with languages separated from skills", () => {
    const p = heuristicProfile(CV);
    expect(p.fullName).toBe("Camille Martin");
    expect(p.languages).toEqual(expect.arrayContaining(["English", "Spanish"]));
    expect(p.skills).not.toContain("English");
    expect(p.experienceYears).toBeLessThanOrEqual(2);
  });
});

describe("heuristic scoring", () => {
  const profile = heuristicProfile(CV);
  const fit = {
    id: "a",
    title: "Chargé(e) de marketing digital – Alternance",
    contractType: "Alternance",
    description: "Campagnes Google Ads, SEO, réseaux sociaux, Google Analytics, reporting Excel. Anglais courant.",
  };
  const senior = {
    id: "b",
    title: "Directeur Commercial France",
    contractType: "CDI",
    description: "15 ans d'expérience, management d'équipe, négociation grands comptes, stratégie commerciale.",
  };
  const unrelated = {
    id: "c",
    title: "Développeur Java Senior",
    contractType: "CDI",
    description: "Microservices Java Spring Boot, Kafka, Kubernetes, PostgreSQL. Méthode Agile Scrum.",
  };

  it("ranks a matching junior role above a senior or unrelated one", () => {
    const a = heuristicScore(fit, profile, CV);
    const b = heuristicScore(senior, profile, CV);
    const c = heuristicScore(unrelated, profile, CV);
    expect(a.score).toBeGreaterThanOrEqual(8);
    expect(b.score).toBeLessThan(a.score);
    expect(c.score).toBeLessThanOrEqual(3);
    expect(a.method).toBe("heuristic");
    expect(a.explanation).toMatch(/Heuristic estimate/);
  });

  it("always returns an integer between 1 and 10", () => {
    for (const job of [fit, senior, unrelated, { id: "d", title: "x", contractType: null, description: null }]) {
      const s = heuristicScore(job, profile, CV).score;
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(10);
    }
  });

  it("lists matching and missing skills", () => {
    const r = heuristicScore(unrelated, profile, CV);
    expect(r.missingSkills).toEqual(expect.arrayContaining(["Agile"]));
  });
});

describe("templates", () => {
  it("writes a French letter naming the job and company", () => {
    const t = templateLetter({ title: "Business Developer", company: "Kelvio", location: "Paris" }, heuristicProfile(CV), ["CRM", "Sales"], "fr", "Satine Liotaud");
    expect(t.coverLetter).toContain("Business Developer");
    expect(t.coverLetter).toContain("Kelvio");
    expect(t.emailSubject).toBe("Candidature – Business Developer");
  });

  it("writes an English letter and falls back to the owner name", () => {
    const p = { ...heuristicProfile(CV), fullName: null };
    const t = templateLetter({ title: "Analyst", company: null, location: null }, p, [], "en", "Satine Liotaud");
    expect(t.coverLetter).toContain("Satine Liotaud");
    expect(t.coverLetter).toContain("your company");
  });

  it("turns missing skills into CV suggestions", () => {
    const s = heuristicCvSuggestions(["SQL", "Python"], "Data Analyst");
    expect(s[0]).toMatchObject({ section: "Skills", priority: "high" });
    expect(s.at(-1)?.section).toBe("Headline");
  });
});
