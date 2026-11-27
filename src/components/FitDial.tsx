import clsx from "clsx";

/**
 * The fit dial: ten arc segments, one per score point. Filled segments use the
 * single-hue fit ramp (brighter = better fit); the number sits in the centre.
 */
export function fitColor(score: number | null): string {
  if (score == null) return "var(--color-dim)";
  if (score >= 8) return "var(--color-fit-hi)";
  if (score >= 5) return "var(--color-fit-mid)";
  return "var(--color-fit-lo)";
}

export function FitDial({
  score,
  size = 44,
  animate = false,
  label,
  className,
}: {
  score: number | null;
  size?: number;
  animate?: boolean;
  label?: string;
  className?: string;
}) {
  const segments = 10;
  const r = 42;
  const stroke = size >= 100 ? 7 : 9;
  const gapDeg = size >= 100 ? 4 : 7;
  const span = 300; // leave an opening at the bottom
  const start = -150;
  const segDeg = (span - gapDeg * (segments - 1)) / segments;
  const color = fitColor(score);

  const arc = (i: number) => {
    const a0 = ((start + i * (segDeg + gapDeg)) * Math.PI) / 180;
    const a1 = ((start + i * (segDeg + gapDeg) + segDeg) * Math.PI) / 180;
    const p = (a: number) => [50 + r * Math.sin(a), 50 - r * Math.cos(a)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };

  const aria = label ?? (score == null ? "Not scored yet" : `Fit score ${score} out of 10`);

  return (
    <div
      className={clsx("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={aria}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} className="absolute inset-0 overflow-visible">
        {Array.from({ length: segments }, (_, i) => {
          const on = score != null && i < score;
          return (
            <path
              key={i}
              d={arc(i)}
              fill="none"
              strokeLinecap="butt"
              strokeWidth={stroke}
              stroke={on ? color : "var(--color-fit-track)"}
              className={clsx(on && animate && "dial-seg-animate")}
              style={on && animate ? { animationDelay: `${120 + i * 55}ms` } : undefined}
            />
          );
        })}
      </svg>
      <span
        className="font-display tabular relative leading-none"
        style={{
          fontSize: size >= 100 ? size * 0.36 : size * 0.38,
          fontWeight: 650,
          color: score == null ? "var(--color-fog)" : "var(--color-ink)",
          marginTop: size * 0.02,
        }}
        aria-hidden
      >
        {score ?? "–"}
      </span>
    </div>
  );
}
