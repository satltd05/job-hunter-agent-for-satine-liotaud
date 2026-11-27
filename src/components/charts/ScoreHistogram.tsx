"use client";

import { useState } from "react";

/**
 * Distribution of fit scores (1–10). One series → one hue, no legend.
 * Hover / focus a bar for the exact count; a table is available to screen readers.
 */
export function ScoreHistogram({ scores }: { scores: number[] }) {
  const counts = Array.from({ length: 10 }, (_, i) => scores.filter((s) => s === i + 1).length);
  const max = Math.max(1, ...counts);
  const [active, setActive] = useState<number | null>(null);
  const total = scores.length;

  const W = 420;
  const H = 150;
  const padB = 22;
  const padT = 18;
  const gap = 6;
  const barW = (W - gap * 9) / 10;
  const plotH = H - padB - padT;
  const peak = counts.indexOf(Math.max(...counts));

  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Score distribution of ${total} scored jobs`}>
        {[0.5, 1].map((t) => (
          <line key={t} x1={0} x2={W} y1={padT + plotH * (1 - t)} y2={padT + plotH * (1 - t)} stroke="rgba(255,255,255,0.06)" />
        ))}
        <line x1={0} x2={W} y1={padT + plotH} y2={padT + plotH} stroke="rgba(255,255,255,0.18)" />
        {counts.map((c, i) => {
          const h = c === 0 ? 0 : Math.max(3, (c / max) * plotH);
          const x = i * (barW + gap);
          const y = padT + plotH - h;
          const isActive = active === i;
          return (
            <g key={i}>
              <rect
                x={x}
                y={padT}
                width={barW}
                height={plotH + padB}
                fill="transparent"
                tabIndex={0}
                aria-label={`Score ${i + 1}: ${c} job${c === 1 ? "" : "s"}`}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="cursor-default outline-none"
              />
              {c > 0 ? (
                <path
                  d={`M ${x} ${y + h} V ${y + 4} Q ${x} ${y} ${x + 4} ${y} H ${x + barW - 4} Q ${x + barW} ${y} ${x + barW} ${y + 4} V ${y + h} Z`}
                  fill={i >= 7 ? "var(--color-fit-hi)" : i >= 4 ? "var(--color-fit-mid)" : "var(--color-fit-lo)"}
                  opacity={active == null || isActive ? 1 : 0.45}
                  pointerEvents="none"
                />
              ) : null}
              {i === peak && c > 0 && active == null ? (
                <text x={x + barW / 2} y={y - 6} textAnchor="middle" className="fill-mist text-[11px] tabular">
                  {c}
                </text>
              ) : null}
              <text x={x + barW / 2} y={H - 6} textAnchor="middle" className="fill-fog text-[11px] tabular" pointerEvents="none">
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>
      {active != null ? (
        <div
          className="glass pointer-events-none absolute -top-2 rounded-lg px-2.5 py-1.5 text-xs text-ink"
          style={{ left: `${((active * (barW + gap) + barW / 2) / W) * 100}%`, transform: "translate(-50%, -100%)" }}
        >
          Score {active + 1}: <span className="tabular font-semibold">{counts[active]}</span> job{counts[active] === 1 ? "" : "s"}
        </div>
      ) : null}
      <figcaption className="sr-only">
        <table>
          <thead>
            <tr>
              <th>Score</th>
              <th>Jobs</th>
            </tr>
          </thead>
          <tbody>
            {counts.map((c, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}
