"use client";

import { useState } from "react";

export interface SourceDatum {
  id: string;
  label: string;
  color: string;
  count: number;
  modeLabel: string;
}

/** Jobs per source: direct-labelled horizontal bars (one series, one hue). */
export function SourceBars({ data }: { data: SourceDatum[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const [active, setActive] = useState<string | null>(null);
  return (
    <ul className="space-y-3" aria-label="Jobs per source">
      {data.map((d) => (
        <li
          key={d.id}
          tabIndex={0}
          onMouseEnter={() => setActive(d.id)}
          onMouseLeave={() => setActive(null)}
          onFocus={() => setActive(d.id)}
          onBlur={() => setActive(null)}
          className="outline-none"
          aria-label={`${d.label}: ${d.count} jobs, ${d.modeLabel}`}
        >
          <div className="mb-1 flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 text-mist">
              <span className="size-2 rounded-full" style={{ background: d.color }} aria-hidden />
              {d.label}
              {active === d.id ? <span className="text-fog">{d.modeLabel}</span> : null}
            </span>
            <span className="tabular text-ink">{d.count}</span>
          </div>
          <div className="h-2 rounded-full bg-white/[0.06]">
            <div
              className="h-2 rounded-full transition-[width] duration-500 motion-reduce:transition-none"
              style={{
                width: `${d.count === 0 ? 0 : Math.max(2, (d.count / max) * 100)}%`,
                background: "var(--color-iris)",
                opacity: active == null || active === d.id ? 1 : 0.45,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
