// @vitest-environment jsdom
import { createRequire } from "node:module";
import { beforeEach, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const ex = require("../extension/extractors.js");

const NOW = new Date("2026-11-27T10:00:00Z").getTime();

function load(html: string, title = "Jobs") {
  document.head.innerHTML = `<title>${title}</title>`;
  document.body.innerHTML = html;
}

beforeEach(() => {
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe("detectSite", () => {
  it("recognises the four supported sites", () => {
    expect(ex.detectSite("https://www.welcometothejungle.com/fr/jobs")).toBe("wttj");
    expect(ex.detectSite("https://fr.indeed.com/jobs?q=x")).toBe("indeed");
    expect(ex.detectSite("https://www.hellowork.com/fr-fr/emploi/recherche.html")).toBe("hellowork");
    expect(ex.detectSite("https://www.meteojob.com/jobs")).toBe("meteojob");
    expect(ex.detectSite("https://www.linkedin.com/jobs")).toBeNull();
  });
});

describe("Indeed search results (structure observed on fr.indeed.com, Nov 2026)", () => {
  const html = `
  <ul>
    <li><div class="cardOutline"><div class="job_seen_beacon">
      <h2 class="jobTitle"><a class="jcs-JobTitle" data-jk="b10bbee58bc37bd1" href="/rc/clk?jk=b10bbee58bc37bd1"><span title="Chargé de marketing opérationnel H/F">Chargé de marketing opérationnel H/F</span></a></h2>
      <div>Candidature simplifiée</div>
      <div data-testid="timing-attribute"><span data-testid="company-name">BCAUTO ENCHERES</span><div data-testid="text-location">Alfortville (94)</div></div>
      <ul><li data-testid="attribute_snippet_testid salary-snippet-container">De 35 000 € à 36 000 € par an</li>
      <li data-testid="attribute_snippet_testid">CDI</li><li data-testid="attribute_snippet_testid">Temps plein +1</li></ul>
      <div data-testid="jobsnippet_footer"><ul><li>Gestion des campagnes emailing et réseaux sociaux.</li></ul></div>
    </div></div></li>
    <li><div class="job_seen_beacon">
      <a data-jk="05bcd1c7d4b802d7" href="/rc/clk?jk=05bcd1c7d4b802d7"><span title="Senior Marketing Specialist">Senior Marketing Specialist</span></a>
      <span data-testid="company-name">Acme</span><div data-testid="text-location">Paris (75)</div>
    </div></li>
  </ul>`;

  it("extracts every card with company, location, salary and contract", () => {
    load(html);
    const r = ex.extract(document, "https://fr.indeed.com/jobs?q=marketing&l=Paris", NOW);
    expect(r.site).toBe("indeed");
    expect(r.pageType).toBe("list");
    expect(r.listings).toHaveLength(2);
    expect(r.listings[0]).toMatchObject({
      externalId: "b10bbee58bc37bd1",
      url: "https://fr.indeed.com/viewjob?jk=b10bbee58bc37bd1",
      title: "Chargé de marketing opérationnel H/F",
      company: "BCAUTO ENCHERES",
      location: "Alfortville (94)",
      salary: "De 35 000 € à 36 000 € par an",
      contractType: "CDI",
    });
    expect(r.listings[0].description).toContain("emailing");
  });

  it("attaches the right-pane description to the selected offer", () => {
    load(html + `<div id="jobDescriptionText"><p>Full description of the offer.</p><p>Second paragraph.</p></div>`);
    const r = ex.extract(document, "https://fr.indeed.com/jobs?q=marketing&vjk=05bcd1c7d4b802d7", NOW);
    const selected = r.listings.find((l: { externalId: string }) => l.externalId === "05bcd1c7d4b802d7");
    expect(selected.description).toBe("Full description of the offer.\nSecond paragraph.");
  });

  it("reads a single offer page (viewjob)", () => {
    load(`<h1 data-testid="jobsearch-JobInfoHeader-title">Business Developer - job post</h1>
      <div data-testid="inlineHeader-companyName">Kelvio</div>
      <div data-testid="inlineHeader-companyLocation">Paris (75)</div>
      <div id="jobDescriptionText"><p>Prospection B2B et négociation.</p></div>`);
    const r = ex.extract(document, "https://fr.indeed.com/viewjob?jk=abc123", NOW);
    expect(r.pageType).toBe("detail");
    expect(r.listings[0]).toMatchObject({
      externalId: "abc123",
      title: "Business Developer",
      company: "Kelvio",
      location: "Paris (75)",
      description: "Prospection B2B et négociation.",
    });
  });
});

describe("HelloWork search results (structure observed Nov 2026)", () => {
  it("uses the card id, link text and aria-label", () => {
    load(`<ul>
      <li data-id-storage-target="item" data-id-storage-item-id="85882505">
        <button>Ajouter l'offre aux favoris</button>
        <div>Suivi de candidature</div>
        <a href="/fr-fr/emplois/85882505.html" title="Chef de Projet Marketing H/F - Xelians"
           aria-label="Voir offre de Chef de Projet Marketing H/F à Paris 16e - 75, chez Xelians, super recruteur, pour un CDI, avec un salaire de 42 000 - 47 000 € / an, en temps plein, Télétravail partiel">
          <h3><p>Chef de Projet Marketing H/F</p><p>Xelians</p></h3>
        </a>
        <div>Super recruteur</div>
        <div>Paris 16e - 75</div><div>CDI</div><div>42 000 - 47 000 € / an</div><div>Télétravail partiel</div>
        <div>Voir l’offre</div><div>il y a 1 jour</div>
      </li></ul>`);
    const r = ex.extract(document, "https://www.hellowork.com/fr-fr/emploi/recherche.html?k=marketing", NOW);
    expect(r.listings).toHaveLength(1);
    expect(r.listings[0]).toMatchObject({
      externalId: "85882505",
      url: "https://www.hellowork.com/fr-fr/emplois/85882505.html",
      title: "Chef de Projet Marketing H/F",
      company: "Xelians",
      location: "Paris 16e - 75",
      contractType: "CDI",
      salary: "42 000 - 47 000 € / an",
      remote: "Télétravail partiel",
    });
    expect(r.listings[0].publishedAt).toBe(new Date(NOW - 86_400_000).toISOString());
  });

  it("parses aria-labels even when the title contains ' à '", () => {
    const p = ex.parseHelloworkAria(
      "Voir offre de Conseiller à distance H/F à Lyon - 69, chez Acme, pour un CDD, en temps plein",
    );
    expect(p).toMatchObject({ location: "Lyon - 69", contractType: "CDD" });
  });
});

describe("Meteojob search results (structure observed Nov 2026)", () => {
  it("reads title, company logo alt, and classifies the other lines", () => {
    load(`<article class="d-flex cc-job-offer cc-job-offer-list-item__card">
      <cc-job-offer-logo class="cc-job-offer-logo"><a title="Voir toutes les offres"><img alt="Michael Page" src="/x.png"></a></cc-job-offer-logo>
      <div><div><span class="cc-badge"><mat-icon aria-hidden="true" class="material-symbols-outlined">sunny</mat-icon><span>Nouveau</span></span>
      <h2><a class="cc-job-offer-list-item__link" href="/jobs/58351952">Directeur Marketing SaaS (H/F)</a></h2></div>
      <div>Michael Page</div>
      <div><mat-icon aria-hidden="true">place</mat-icon><span>Paris 08 (75)</span></div>
      <div>CDI</div><div>60 000 € - 75 000 € par an</div><div>Il y a 3 heures</div>
      <a class="btn cc-job-offer-list-item__cta">Voir l'offre</a></div>
    </article>`);
    const r = ex.extract(document, "https://www.meteojob.com/jobs?what=marketing", NOW);
    expect(r.listings[0]).toMatchObject({
      externalId: "58351952",
      url: "https://www.meteojob.com/jobs/58351952",
      title: "Directeur Marketing SaaS (H/F)",
      company: "Michael Page",
      location: "Paris 08 (75)",
      contractType: "CDI",
      salary: "60 000 € - 75 000 € par an",
    });
    expect(r.listings[0].publishedAt).toBe(new Date(NOW - 3 * 3_600_000).toISOString());
  });
});

describe("Welcome to the Jungle", () => {
  it("extracts list cards from job links", () => {
    load(`<ul>
      <li data-testid="search-results-list-item-wrapper">
        <a href="/fr/companies/kelvio/jobs/business-developer-junior_paris"><img alt="Kelvio"></a>
        <a href="/fr/companies/kelvio/jobs/business-developer-junior_paris"><h4>Business Developer Junior</h4></a>
        <div>Paris</div><div>CDI</div><div>Télétravail fréquent</div><div>Salaire : 40K à 45K €</div>
      </li>
      <li data-testid="search-results-list-item-wrapper">
        <a href="/fr/companies/tandem-pay/jobs/customer-success-manager"><h4>Customer Success Manager</h4></a>
        <div>Paris</div><div>Stage</div>
      </li></ul>`);
    const r = ex.extract(document, "https://www.welcometothejungle.com/fr/jobs?query=marketing", NOW);
    expect(r.listings).toHaveLength(2);
    expect(r.listings[0]).toMatchObject({
      externalId: "kelvio/business-developer-junior_paris",
      url: "https://www.welcometothejungle.com/fr/companies/kelvio/jobs/business-developer-junior_paris",
      title: "Business Developer Junior",
      company: "Kelvio",
      location: "Paris",
      contractType: "CDI",
      remote: "Télétravail fréquent",
    });
    expect(r.listings[1].company).toBe("Tandem Pay");
  });

  it("prefers JSON-LD JobPosting on an offer page", () => {
    load(`<h1>Fallback title</h1>
      <script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org",
        "@type": "JobPosting",
        title: "Chargé(e) de marketing digital",
        datePosted: "2026-11-25",
        employmentType: "INTERN",
        hiringOrganization: { "@type": "Organization", name: "Maison Ardoise" },
        jobLocation: { "@type": "Place", address: { addressLocality: "Paris", postalCode: "75011" } },
        baseSalary: { currency: "EUR", value: { minValue: 1200, maxValue: 1400, unitText: "MONTH" } },
        description: "<p>Gestion des campagnes <b>Google Ads</b>.</p><ul><li>SEO</li></ul>",
      })}</script>`);
    const r = ex.extract(document, "https://www.welcometothejungle.com/fr/companies/maison-ardoise/jobs/marketing-digital", NOW);
    expect(r.pageType).toBe("detail");
    expect(r.listings[0]).toMatchObject({
      externalId: "maison-ardoise/marketing-digital",
      title: "Chargé(e) de marketing digital",
      company: "Maison Ardoise",
      location: "Paris (75)",
      contractType: "Stage",
      publishedAt: "2026-11-25",
    });
    expect(r.listings[0].salary).toMatch(/1\s?200 – 1\s?400 EUR \/ mois/);
    expect(r.listings[0].description).toBe("Gestion des campagnes Google Ads.\nSEO");
  });
});

describe("safety and edge cases", () => {
  it("does nothing on a security-check page", () => {
    load(`<iframe src="https://challenges.cloudflare.com/x"></iframe>`, "Just a moment...");
    const r = ex.extract(document, "https://fr.indeed.com/jobs?q=x", NOW);
    expect(r.listings).toHaveLength(0);
    expect(r.warnings[0]).toMatch(/security check/);
  });

  it("refuses unsupported sites", () => {
    load(`<a data-jk="1">x</a>`);
    const r = ex.extract(document, "https://example.com/jobs", NOW);
    expect(r.site).toBeNull();
    expect(r.listings).toHaveLength(0);
  });

  it("explains an empty page", () => {
    load(`<p>Nothing</p>`);
    const r = ex.extract(document, "https://www.hellowork.com/fr-fr/", NOW);
    expect(r.listings).toHaveLength(0);
    expect(r.warnings[0]).toMatch(/No offer found/);
  });

  it("parses French and English relative dates", () => {
    expect(ex.parseRelativeDate("Publiée il y a 5 jours", NOW)).toBe(new Date(NOW - 5 * 86_400_000).toISOString());
    expect(ex.parseRelativeDate("hier", NOW)).toBe(new Date(NOW - 86_400_000).toISOString());
    expect(ex.parseRelativeDate("Posted 2 days ago", NOW)).toBe(new Date(NOW - 2 * 86_400_000).toISOString());
    expect(ex.parseRelativeDate("Il y a 30+ jours", NOW)).toBe(new Date(NOW - 30 * 86_400_000).toISOString());
    expect(ex.parseRelativeDate("Employeur actif", NOW)).toBeNull();
  });
});
