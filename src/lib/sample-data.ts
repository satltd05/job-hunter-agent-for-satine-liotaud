import type { JobInput, JobSource } from "./types";

/**
 * FICTIONAL demo listings. Every record is flagged `isSample: true`, uses the
 * "sample" collection mode, a fictional company marked "(exemple)", no link to
 * a real website and reserved example.com email addresses. The dashboard shows
 * a SAMPLE badge on each of them and sending emails is disabled for them.
 */
interface SampleSeed {
  source: JobSource;
  title: string;
  company: string;
  location: string;
  contractType: string;
  salary?: string;
  remote?: string;
  daysAgo: number;
  description: string;
}

const SEEDS: SampleSeed[] = [
  {
    source: "france_travail",
    title: "Chargé(e) de marketing digital – Alternance",
    company: "Maison Ardoise (exemple)",
    location: "75 - Paris 11e",
    contractType: "Contrat d'apprentissage · Alternance",
    salary: "Selon grille alternance",
    daysAgo: 0,
    description:
      "Au sein d'une marque française de décoration en forte croissance, vous participez à la stratégie d'acquisition digitale : gestion des campagnes Google Ads et Meta, optimisation SEO du site e-commerce Shopify, création de contenus pour Instagram et LinkedIn, suivi des KPI dans Google Analytics 4 et reporting hebdomadaire sur Excel. Profil : école de commerce (Master), anglais courant, sens de l'analyse, première expérience en marketing digital appréciée.",
  },
  {
    source: "wttj",
    title: "Business Developer Junior (H/F)",
    company: "Kelvio (exemple)",
    location: "Paris",
    contractType: "CDI",
    salary: "38K à 42K € + variable",
    remote: "Télétravail partiel",
    daysAgo: 1,
    description:
      "Startup SaaS B2B (gestion énergétique des bâtiments). Missions : prospection de nouveaux clients grands comptes, qualification de leads, démonstrations produit, négociation et closing, suivi du pipeline dans HubSpot. Vous travaillez avec l'équipe marketing sur des campagnes d'emailing. Profil : école de commerce, première expérience en vente B2B (stage ou alternance), excellent relationnel, anglais professionnel.",
  },
  {
    source: "hellowork",
    title: "Assistant(e) Chef de Produit – Stage 6 mois",
    company: "Laboratoires Sénevé (exemple)",
    location: "Lyon 7e - 69",
    contractType: "Stage",
    salary: "1 200 € / mois",
    daysAgo: 2,
    description:
      "Rattaché(e) à la cheffe de produit d'une gamme cosmétique, vous participez au lancement de nouveaux produits : études de marché et veille concurrentielle, analyse des ventes (Excel, Power BI), brief des agences, coordination avec la R&D et la supply chain, préparation des outils d'aide à la vente. Profil : Master en marketing / école de commerce, rigueur, aisance avec les chiffres, anglais courant.",
  },
  {
    source: "indeed",
    title: "Consultant(e) Junior Stratégie & Organisation",
    company: "Cabinet Orée Conseil (exemple)",
    location: "La Défense (92)",
    contractType: "CDI",
    salary: "45 000 € par an",
    daysAgo: 1,
    description:
      "Cabinet de conseil indépendant. Vous intervenez sur des missions de stratégie, de transformation et de pilotage de projets pour des clients du CAC 40 : diagnostics, benchmarks, business plans, animation d'ateliers, construction de tableaux de bord. Maîtrise de PowerPoint et Excel indispensable. Profil : grande école de commerce ou d'ingénieur, stage en conseil apprécié, esprit de synthèse, anglais courant.",
  },
  {
    source: "meteojob",
    title: "Chargé(e) de communication événementielle",
    company: "Festival Horizon Sud (exemple)",
    location: "Marseille (13)",
    contractType: "CDD 12 mois",
    salary: "2 300 € brut / mois",
    daysAgo: 3,
    description:
      "Vous pilotez la communication des événements : plan de communication, réseaux sociaux, relations presse, partenariats, création de supports avec Canva et la suite Adobe, coordination des prestataires et gestion du budget. Profil : formation en communication ou école de commerce, créativité, organisation, première expérience en événementiel.",
  },
  {
    source: "wttj",
    title: "Customer Success Manager – Marché France",
    company: "Tandem Pay (exemple)",
    location: "Paris",
    contractType: "CDI",
    salary: "40K à 46K €",
    remote: "Télétravail fréquent",
    daysAgo: 4,
    description:
      "Fintech B2B. Vous accompagnez un portefeuille de 60 clients PME : onboarding, formation, suivi de la satisfaction client, détection d'opportunités d'upsell, réduction du churn. Vous remontez les besoins à l'équipe produit. Outils : Salesforce, Notion, Intercom. Profil : 1 à 2 ans d'expérience en relation client ou account management, anglais courant, appétence pour la tech.",
  },
  {
    source: "france_travail",
    title: "Acheteur / Acheteuse junior",
    company: "Groupe Varenne Distribution (exemple)",
    location: "59 - Lille",
    contractType: "CDI",
    salary: "Annuel de 34 000 à 38 000 Euros",
    daysAgo: 2,
    description:
      "Au sein de la direction des achats, vous participez au sourcing de fournisseurs internationaux, à la négociation des prix et conditions, au suivi des commandes et des approvisionnements, et à l'analyse des performances fournisseurs (Excel, SAP). Profil : école de commerce, spécialisation achats ou supply chain appréciée, anglais courant, une seconde langue (espagnol ou chinois) est un plus.",
  },
  {
    source: "hellowork",
    title: "Data Analyst Marketing (H/F)",
    company: "Ondine Retail (exemple)",
    location: "Paris 9e - 75",
    contractType: "CDI",
    salary: "45 000 - 52 000 € / an",
    remote: "Télétravail partiel",
    daysAgo: 5,
    description:
      "Vous analysez les performances des campagnes marketing et le comportement des clients : requêtes SQL, modélisation, dashboards Tableau et Power BI, tests A/B, segmentation CRM. Vous présentez vos recommandations aux équipes marketing. Profil : formation école de commerce ou ingénieur avec spécialisation data, maîtrise de SQL et Python, 2 ans d'expérience minimum.",
  },
  {
    source: "indeed",
    title: "Directeur Commercial France (H/F)",
    company: "Industries Cobalt (exemple)",
    location: "Lyon (69)",
    contractType: "CDI",
    salary: "De 95 000 € à 120 000 € par an",
    daysAgo: 6,
    description:
      "Membre du comité de direction, vous définissez et déployez la stratégie commerciale France, managez une équipe de 25 commerciaux et key account managers, pilotez le budget et les grands comptes industriels. Profil : 15 ans d'expérience minimum dont 8 en direction commerciale, leadership confirmé, réseau dans l'industrie.",
  },
  {
    source: "meteojob",
    title: "Chef de projet e-commerce – Alternance",
    company: "Atelier Pivoine (exemple)",
    location: "Bordeaux (33)",
    contractType: "Alternance",
    salary: "Selon convention",
    daysAgo: 1,
    description:
      "Vous gérez le site e-commerce et les marketplaces de la marque : mise en ligne des produits, animation commerciale, emailing et newsletters, suivi des ventes et des KPI, coordination avec la logistique. Outils : Shopify, Klaviyo, Google Analytics. Profil : Master en école de commerce, intérêt pour le e-commerce et la mode, rigueur, anglais.",
  },
  {
    source: "france_travail",
    title: "Développeur Java Senior (H/F)",
    company: "Numéris Banque (exemple)",
    location: "92 - Nanterre",
    contractType: "CDI",
    salary: "Annuel de 60 000 à 70 000 Euros",
    daysAgo: 3,
    description:
      "Vous concevez et développez des microservices Java / Spring Boot pour le système d'information bancaire, en méthode Agile Scrum. Environnement : Kafka, Kubernetes, PostgreSQL, CI/CD. Profil : diplôme d'ingénieur, 7 ans d'expérience en développement Java, maîtrise des architectures distribuées.",
  },
  {
    source: "wttj",
    title: "Chargé(e) de développement international – VIE Espagne",
    company: "Vignobles Altamira (exemple)",
    location: "Madrid, Espagne",
    contractType: "VIE",
    salary: "Indemnité VIE",
    daysAgo: 2,
    description:
      "Mission VIE de 18 mois. Vous développez les ventes export de la maison sur le marché espagnol : prospection de distributeurs et cavistes, organisation de salons, négociation commerciale, études de marché, reporting au siège. Profil : école de commerce, espagnol courant indispensable, anglais, goût pour le commerce international.",
  },
];

export const SAMPLE_COUNT = SEEDS.length;

export function buildSampleJobs(now: Date = new Date()): JobInput[] {
  return SEEDS.map((s, i) => ({
    source: s.source,
    collectionMode: "sample",
    externalId: `sample-${String(i + 1).padStart(3, "0")}`,
    url: null,
    title: s.title,
    company: s.company,
    location: s.location,
    contractType: s.contractType,
    salary: s.salary ?? null,
    remote: s.remote ?? null,
    description: s.description,
    contactEmail: `recrutement+${i + 1}@example.com`,
    publishedAt: new Date(now.getTime() - s.daysAgo * 86_400_000).toISOString(),
    isSample: true,
  }));
}
