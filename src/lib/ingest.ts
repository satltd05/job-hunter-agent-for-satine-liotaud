import { z } from "zod";
import type { BrowserSource, JobInput } from "./types";

/** Payload sent by the Chrome extension (see extension/popup.js). */
const optionalText = (max: number) =>
  z
    .string()
    .nullish()
    .transform((v) => {
      const t = v?.replace(/\s+\n/g, "\n").trim();
      return t ? t.slice(0, max) : null;
    });

export const listingSchema = z.object({
  externalId: z.string().trim().min(1).max(300),
  url: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => (v && /^https?:\/\//i.test(v) ? v : null)),
  title: z.string().trim().min(2).max(300),
  company: optionalText(200),
  location: optionalText(200),
  contractType: optionalText(120),
  salary: optionalText(200),
  remote: optionalText(120),
  description: optionalText(20000),
  contactEmail: optionalText(200),
  publishedAt: z
    .string()
    .nullish()
    .transform((v) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null)),
});

export const BROWSER_SOURCE_IDS = ["wttj", "indeed", "hellowork", "meteojob"] as const;

export const ingestSchema = z.object({
  source: z.enum(BROWSER_SOURCE_IDS),
  pageUrl: z.string().max(2000).optional(),
  pageType: z.enum(["list", "detail", "unknown"]).default("unknown"),
  extensionVersion: z.string().max(20).optional(),
  listings: z.array(z.unknown()).max(200),
});

export type IngestPayload = z.infer<typeof ingestSchema>;

export function toJobInputs(source: BrowserSource, rawListings: unknown[]): { jobs: JobInput[]; rejected: number } {
  const jobs: JobInput[] = [];
  let rejected = 0;
  for (const raw of rawListings) {
    const parsed = listingSchema.safeParse(raw);
    if (!parsed.success) {
      rejected++;
      continue;
    }
    const l = parsed.data;
    jobs.push({
      source,
      collectionMode: "browser_extension",
      externalId: l.externalId,
      url: l.url,
      title: l.title,
      company: l.company,
      location: l.location,
      contractType: l.contractType,
      salary: l.salary,
      remote: l.remote,
      description: l.description,
      contactEmail: l.contactEmail && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(l.contactEmail) ? l.contactEmail : null,
      publishedAt: l.publishedAt,
      isSample: false,
    });
  }
  return { jobs, rejected };
}
