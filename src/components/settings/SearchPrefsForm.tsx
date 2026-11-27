"use client";

import clsx from "clsx";
import { useState } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/client-api";
import type { SearchPrefs } from "@/lib/types";

const CONTRACTS = [
  { id: "CDI", label: "CDI" },
  { id: "CDD", label: "CDD" },
  { id: "MIS", label: "Intérim" },
  { id: "SAI", label: "Saisonnier" },
  { id: "LIB", label: "Libéral / freelance" },
];

const field =
  "h-10 w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 text-sm text-ink placeholder:text-dim outline-none focus-visible:border-fit-hi/60";

export function SearchPrefsForm({ initial }: { initial: SearchPrefs }) {
  const [keywords, setKeywords] = useState(initial.keywords.join(", "));
  const [locationLabel, setLocationLabel] = useState(initial.locationLabel);
  const [departements, setDepartements] = useState(initial.departements);
  const [contracts, setContracts] = useState<string[]>(initial.contractTypes);
  const [since, setSince] = useState(initial.publishedSinceDays);
  const [max, setMax] = useState(initial.maxResultsPerKeyword);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api("/api/settings", {
        method: "PUT",
        json: {
          keywords: keywords.split(",").map((k) => k.trim()).filter(Boolean),
          locationLabel,
          departements,
          contractTypes: contracts,
          publishedSinceDays: since,
          maxResultsPerKeyword: max,
        },
      });
      setMessage({ ok: true, text: "Search preferences saved. They apply from the next sync." });
    } catch (err) {
      setMessage({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <label className="block space-y-1">
        <span className="text-xs text-fog">Keywords, separated by commas (up to 5, each searched separately)</span>
        <input value={keywords} onChange={(e) => setKeywords(e.target.value)} className={field} placeholder="marketing, business developer" />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-xs text-fog">City for the browser job sites</span>
          <input value={locationLabel} onChange={(e) => setLocationLabel(e.target.value)} className={field} placeholder="Paris" />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-fog">France Travail departments (codes)</span>
          <input value={departements} onChange={(e) => setDepartements(e.target.value)} className={field} placeholder="75,92,93" />
        </label>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-xs text-fog">France Travail contract types (none selected = all)</legend>
        <div className="flex flex-wrap gap-2">
          {CONTRACTS.map((c) => {
            const on = contracts.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => setContracts((prev) => (on ? prev.filter((x) => x !== c.id) : [...prev, c.id]))}
                className={clsx(
                  "h-8 rounded-full border px-3 text-xs",
                  on ? "border-fit-hi/40 bg-fit-hi/10 text-fit-hi" : "border-white/10 text-fog hover:text-ink",
                )}
              >
                {c.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-dim">Apprenticeships (alternance) appear as CDD or CDI with the “Alternance” mention.</p>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-xs text-fog">Published within</span>
          <select value={since} onChange={(e) => setSince(Number(e.target.value) as SearchPrefs["publishedSinceDays"])} className={field}>
            {[1, 3, 7, 14, 31].map((d) => (
              <option key={d} value={d}>
                {d === 1 ? "the last day" : `the last ${d} days`}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-fog">Max offers per keyword (France Travail)</span>
          <input type="number" min={5} max={150} value={max} onChange={(e) => setMax(Number(e.target.value))} className={field} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? "Saving…" : "Save preferences"}
        </Button>
        {message ? (
          <p role="status" className={message.ok ? "text-sm text-ok" : "text-sm text-danger"}>
            {message.text}
          </p>
        ) : null}
      </div>
    </form>
  );
}
