/**
 * Deterministic fallback used when Gemini is not configured or unavailable.
 * Everything produced here is labelled "heuristic" / "template" in the UI so it
 * is never confused with Gemini output.
 */
import type { CvProfileData, CvSuggestion, Job, ScoreResult } from "./types";

/** Skill / keyword dictionary: canonical label → aliases (accent-free, lowercase). */
const SKILLS: Record<string, string[]> = {
  "Digital marketing": ["marketing digital", "digital marketing", "webmarketing", "web marketing"],
  Marketing: ["marketing"],
  "Product marketing": ["product marketing", "marketing produit", "chef de produit", "product manager"],
  "Brand management": ["brand", "branding", "marque", "brand management"],
  "Market research": ["market research", "etude de marche", "etudes de marche", "veille concurrentielle", "benchmark"],
  SEO: ["seo", "referencement naturel"],
  SEA: ["sea", "google ads", "adwords", "referencement payant"],
  "Social media": ["social media", "reseaux sociaux", "community management", "community manager", "instagram", "linkedin", "tiktok"],
  "Content creation": ["content", "contenu", "copywriting", "redaction", "storytelling"],
  "Email marketing": ["emailing", "email marketing", "newsletter", "marketing automation"],
  "Growth marketing": ["growth", "growth hacking", "acquisition"],
  "E-commerce": ["e-commerce", "ecommerce", "marketplace", "shopify", "prestashop"],
  "Google Analytics": ["google analytics", "ga4"],
  CRM: ["crm", "salesforce", "hubspot", "zoho", "pipedrive"],
  "Business development": ["business development", "business developer", "developpement commercial", "prospection", "lead generation", "new business"],
  Sales: ["vente", "sales", "commercial", "commerciale", "negociation", "negotiation", "closing"],
  "Key account management": ["key account", "grands comptes", "account manager", "gestion de comptes"],
  "Customer success": ["customer success", "relation client", "service client", "customer experience", "satisfaction client"],
  B2B: ["b2b"],
  B2C: ["b2c"],
  "Project management": ["gestion de projet", "project management", "chef de projet", "project manager", "pilotage de projet", "coordination"],
  Agile: ["agile", "scrum", "kanban"],
  "Event management": ["evenementiel", "event", "evenements", "salons"],
  Communication: ["communication", "relations presse", "public relations"],
  Strategy: ["strategie", "strategy", "strategique", "business plan"],
  Consulting: ["conseil", "consulting", "consultant"],
  Entrepreneurship: ["entrepreneuriat", "entrepreneurship", "startup", "start-up", "creation d'entreprise"],
  Finance: ["finance", "financier", "financial", "controle de gestion", "fp&a"],
  Accounting: ["comptabilite", "accounting", "comptable"],
  Audit: ["audit"],
  Budgeting: ["budget", "budgetaire", "budgeting"],
  "Supply chain": ["supply chain", "logistique", "logistics", "approvisionnement"],
  Purchasing: ["achats", "acheteur", "purchasing", "procurement", "sourcing"],
  "International trade": ["international", "export", "import", "commerce international", "international business"],
  "Data analysis": ["data analysis", "analyse de donnees", "data analyst", "analytics", "kpi", "reporting", "tableaux de bord", "dashboard"],
  Excel: ["excel", "vba", "google sheets"],
  "Power BI": ["power bi", "powerbi"],
  Tableau: ["tableau software", "tableau desktop"],
  SQL: ["sql"],
  Python: ["python"],
  "Microsoft Office": ["pack office", "microsoft office", "powerpoint", "word"],
  Canva: ["canva"],
  "Adobe Creative Suite": ["adobe", "photoshop", "illustrator", "indesign", "premiere pro"],
  Figma: ["figma"],
  WordPress: ["wordpress"],
  Notion: ["notion"],
  SAP: ["sap"],
  "Human resources": ["ressources humaines", "human resources", "recrutement", "recruitment", "talent acquisition"],
  CSR: ["rse", "csr", "developpement durable", "sustainability", "esg"],
  Leadership: ["leadership", "management d'equipe", "team management", "encadrement"],
  "Retail / merchandising": ["retail", "merchandising", "visual merchandising", "point de vente"],
  Luxury: ["luxe", "luxury"],
  "Pricing": ["pricing", "politique tarifaire"],
  "Partnerships": ["partenariats", "partnerships", "partenaires"],
  English: ["anglais", "english", "toeic", "toefl", "ielts", "bilingue anglais"],
  Spanish: ["espagnol", "spanish"],
  German: ["allemand", "german"],
  Italian: ["italien", "italian"],
  Chinese: ["chinois", "mandarin", "chinese"],
};

const LANGUAGE_SKILLS = new Set(["English", "Spanish", "German", "Italian", "Chinese"]);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ");
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const PATTERNS: [string, RegExp][] = Object.entries(SKILLS).map(([label, aliases]) => [
  label,
  new RegExp(`(?:^|[^a-z0-9])(?:${aliases.map(escapeRegex).join("|")})(?=$|[^a-z0-9])`, "i"),
]);

export function extractSkills(text: string): string[] {
  const n = normalize(text);
  return PATTERNS.filter(([, re]) => re.test(n)).map(([label]) => label);
}

const JUNIOR_CV = /\b(etudiant|etudiante|student|master|bachelor|licence|alternance|alternant|apprenti|stage|stagiaire|internship|intern|m1|m2|programme grande ecole|pge)\b/;
const SENIOR_JOB = /\b(directeur|directrice|director|head of|vp|vice president|chief|cto|cmo|cfo|senior|sr\.?|lead|principal|responsable national|manager confirme|10 ans|8 ans|7 ans|5 ans d'experience|experience de 5)\b/;
const JUNIOR_JOB = /\b(junior|alternance|alternant|apprentissage|apprenti|stage|stagiaire|internship|intern|debutant|jeune diplome|graduate|v\.?i\.?e)\b/;

export function heuristicProfile(rawText: string): CvProfileData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const nameLine = lines.find((l) => /^[A-Za-zÀ-ÿ'’-]+(?:\s+[A-Za-zÀ-ÿ'’-]+){1,3}$/.test(l) && l.length <= 40) ?? null;
  const skills = extractSkills(rawText);
  const n = normalize(rawText);
  const years = [...n.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => Number(m[0]));
  const span = years.length >= 2 ? Math.max(...years) - Math.min(...years) : null;
  return {
    fullName: nameLine,
    headline:
      lines
        .slice(0, 8)
        .find(
          (l) =>
            l !== nameLine &&
            l.length > 10 &&
            l.length <= 140 &&
            !/@|https?:|www\.|linkedin|\+?\d[\d .-]{7,}/i.test(l) &&
            !/^(exp[ée]rience|formation|education|comp[ée]tences|skills|langues|languages|profil|profile)\b/i.test(l),
        )
        ?.replace(/\s*\((fictional|exemple)[^)]*\)\s*$/i, "") ?? null,
    summary: null,
    skills: skills.filter((s) => !LANGUAGE_SKILLS.has(s)),
    tools: [],
    languages: skills.filter((s) => LANGUAGE_SKILLS.has(s)),
    education: lines.filter((l) => /\b(master|bachelor|licence|msc|mba|ecole|school|universit|esce|bts|dut|bac\b)/i.test(l)).slice(0, 4),
    experiences: [],
    experienceYears: JUNIOR_CV.test(n) ? Math.min(span ?? 1, 2) : span,
    targetRoles: [],
    preferredLocations: [],
  };
}

function jobText(job: Pick<Job, "title" | "description" | "contractType">): string {
  return `${job.title}\n${job.contractType ?? ""}\n${job.description ?? ""}`;
}

export function heuristicScore(
  job: Pick<Job, "id" | "title" | "description" | "contractType">,
  profile: CvProfileData,
  cvText: string,
): ScoreResult {
  const cvSkills = new Set([...profile.skills, ...profile.tools, ...profile.languages, ...extractSkills(cvText)]);
  const jobSkills = extractSkills(jobText(job));
  const matching = jobSkills.filter((s) => cvSkills.has(s));
  const missing = jobSkills.filter((s) => !cvSkills.has(s));

  const coverage = jobSkills.length ? matching.length / jobSkills.length : 0.3;
  const titleN = normalize(job.title);
  const titleHit = [...profile.targetRoles, profile.headline ?? ""]
    .flatMap((r) => normalize(r).split(/[^a-z0-9]+/))
    .filter((w) => w.length > 3)
    .some((w) => titleN.includes(w));

  const cvN = normalize(cvText);
  const junior = (profile.experienceYears ?? 0) < 3 || JUNIOR_CV.test(cvN);
  const jobN = normalize(jobText(job));
  const seniorJob = SENIOR_JOB.test(titleN);
  const juniorJob = JUNIOR_JOB.test(jobN);

  let raw = 1 + 7 * coverage + (titleHit ? 1 : 0) + (junior && juniorJob ? 1 : 0);
  if (junior && seniorJob) raw -= 3;
  const score = Math.max(1, Math.min(10, Math.round(raw)));

  const parts = [
    `Heuristic estimate (keyword matching, not Gemini): ${matching.length} of ${jobSkills.length || "?"} skills detected in the offer also appear in your CV.`,
  ];
  if (junior && seniorJob) parts.push("The role looks senior compared with your current experience level.");
  if (junior && juniorJob) parts.push("The contract/level fits an early-career profile.");
  if (titleHit) parts.push("The job title is close to your target roles.");

  return {
    jobId: job.id,
    score,
    explanation: parts.join(" "),
    matchingSkills: matching.slice(0, 8),
    missingSkills: missing.slice(0, 8),
    method: "heuristic",
  };
}

function lowerFirst(s: string): string {
  // Keep acronyms (e.g. "MBA student") intact.
  return /^[A-ZÀ-Ý][a-zà-ÿ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

export function templateLetter(
  job: Pick<Job, "title" | "company" | "location">,
  profile: CvProfileData,
  matchingSkills: string[],
  language: "fr" | "en",
  ownerName: string,
): { coverLetter: string; emailSubject: string; emailBody: string } {
  const name = profile.fullName || ownerName;
  const company = job.company || (language === "fr" ? "votre entreprise" : "your company");
  const skills = matchingSkills.slice(0, 3);
  if (language === "en") {
    const skillLine = skills.length
      ? `My experience in ${skills.join(", ")} matches the key requirements of this position.`
      : "My background and motivation match the requirements of this position.";
    return {
      emailSubject: `Application – ${job.title}`,
      emailBody: `Dear Hiring Manager,\n\nPlease find attached my application for the ${job.title} position at ${company}, together with my CV.\n\nI would be delighted to discuss my application with you.\n\nBest regards,\n${name}`,
      coverLetter: `Dear Hiring Manager,\n\nI am writing to apply for the ${job.title} position at ${company}${job.location ? ` in ${job.location}` : ""}. ${skillLine}\n\n${profile.headline ? `As ${profile.headline}, ` : ""}I am eager to contribute to your team with rigour, curiosity and a strong sense of initiative.\n\nI would welcome the opportunity to discuss how I can contribute to ${company}. Thank you for your time and consideration.\n\nYours sincerely,\n${name}`,
    };
  }
  const skillLine = skills.length
    ? `Mes compétences en ${skills.join(", ")} répondent directement aux attentes de ce poste.`
    : "Mon parcours et ma motivation correspondent aux exigences de ce poste.";
  return {
    emailSubject: `Candidature – ${job.title}`,
    emailBody: `Madame, Monsieur,\n\nVeuillez trouver ci-joint ma candidature pour le poste de ${job.title} au sein de ${company}, accompagnée de mon CV.\n\nJe me tiens à votre disposition pour un entretien.\n\nCordialement,\n${name}`,
    coverLetter: `Madame, Monsieur,\n\nJe vous adresse ma candidature pour le poste de ${job.title} au sein de ${company}${job.location ? ` à ${job.location}` : ""}. ${skillLine}\n\n${profile.headline ? `Actuellement ${lowerFirst(profile.headline)}, je` : "Je"} souhaite mettre ma rigueur, ma curiosité et mon sens de l'initiative au service de vos équipes.\n\nJe me tiens à votre disposition pour un entretien afin de vous présenter plus en détail ma motivation. Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.\n\n${name}`,
  };
}

export function heuristicCvSuggestions(missingSkills: string[], jobTitle: string): CvSuggestion[] {
  const out: CvSuggestion[] = missingSkills.slice(0, 4).map((skill, i) => ({
    section: "Skills",
    suggestion: `If you have real experience with "${skill}", add it explicitly (with a concrete example or project).`,
    reason: `"${skill}" appears in the offer but was not found in your CV.`,
    priority: i < 2 ? ("high" as const) : ("medium" as const),
  }));
  out.push({
    section: "Headline",
    suggestion: `Align your CV headline with the role title ("${jobTitle}") when it honestly reflects your profile.`,
    reason: "Recruiters and ATS filters scan the headline first.",
    priority: "medium",
  });
  return out;
}
