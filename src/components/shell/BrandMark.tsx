/** Logo: a fit-dial fragment around a target point. */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id="bm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5eead4" />
          <stop offset="1" stopColor="#a78bfa" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="12" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.14)" />
      <path d="M11 27.5 A11 11 0 1 1 29 27.5" fill="none" stroke="url(#bm-g)" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="5.2 3.2" />
      <circle cx="20" cy="20" r="3.6" fill="#5eead4" />
    </svg>
  );
}
