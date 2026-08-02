// Observatory orbital dial — the recurring motif. Pure SVG + CSS animation
// (no client JS). Two modes: a hero instrument dial (with cardinal labels), and
// a service constellation (moons = an agent's services). Reduced-motion is
// handled in globals.css.
import type { ReactNode } from "react";

interface DialLabels {
  top?: string;
  bottom?: string;
  left?: string;
  right?: string;
}

export interface OrbitalMoon {
  label: string;
}

const V = 400;
const C = V / 2;

function moonPositions(n: number): { x: number; y: number }[] {
  if (n === 0) return [];
  const r = 150;
  return Array.from({ length: n }, (_, i) => {
    const a = (-90 + (360 / n) * i) * (Math.PI / 180);
    return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
  });
}

export function OrbitalDial({
  moons = [],
  coreLabel,
  dialLabels,
  className = "",
  caption,
}: {
  moons?: OrbitalMoon[];
  coreLabel?: string;
  dialLabels?: DialLabels;
  className?: string;
  caption?: ReactNode;
}) {
  const pos = moonPositions(moons.length);
  return (
    <figure className={`orbital ${className}`}>
      <svg
        viewBox={`0 0 ${V} ${V}`}
        role="img"
        aria-label="Observatory orbital dial"
      >
        <defs>
          <radialGradient id="od-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e2a65c" stopOpacity="0.5" />
            <stop offset="60%" stopColor="#0b0f16" stopOpacity="1" />
          </radialGradient>
          <radialGradient id="od-field" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#8ce99a" stopOpacity="0.1" />
            <stop offset="70%" stopColor="#8ce99a" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx={C} cy={C} r={196} fill="url(#od-field)" />
        <circle
          className="od-ring bezel"
          cx={C}
          cy={C}
          r={192}
          strokeDasharray="1.5 10.5"
        />
        <circle className="od-ring" cx={C} cy={C} r={168} />
        <circle className="od-ring dash" cx={C} cy={C} r={150} />
        <circle className="od-ring" cx={C} cy={C} r={72} />

        {dialLabels && (
          <g className="od-dial">
            {dialLabels.top && (
              <text x={C} y={16} textAnchor="middle">
                {dialLabels.top}
              </text>
            )}
            {dialLabels.bottom && (
              <text x={C} y={392} textAnchor="middle">
                {dialLabels.bottom}
              </text>
            )}
            {dialLabels.right && (
              <text x={388} y={C + 4} textAnchor="end" className="am">
                {dialLabels.right}
              </text>
            )}
            {dialLabels.left && (
              <text x={12} y={C + 4} textAnchor="start">
                {dialLabels.left}
              </text>
            )}
          </g>
        )}

        <g className="od-sweep">
          <line x1={C} y1={C} x2={C} y2={40} className="od-sweep-line" />
        </g>

        {pos.length > 0 && (
          <g className="spin">
            {pos.map((p, i) => (
              <g
                className="od-moon"
                key={i}
                transform={`translate(${p.x} ${p.y})`}
              >
                <circle className="halo" r={15} />
                <circle r={7} />
                <text x={12} y={4}>
                  {moons[i]!.label}
                </text>
              </g>
            ))}
          </g>
        )}

        <g className="od-core-node">
          <circle cx={C} cy={C} r={44} fill="url(#od-core)" />
          <circle className="od-core-ring" cx={C} cy={C} r={30} />
          {coreLabel ? (
            <text x={C} y={C + 5} textAnchor="middle" className="od-core-label">
              {coreLabel}
            </text>
          ) : (
            <>
              <line
                x1={C}
                y1={C - 16}
                x2={C}
                y2={C + 16}
                className="od-cross"
              />
              <line
                x1={C - 16}
                y1={C}
                x2={C + 16}
                y2={C}
                className="od-cross"
              />
              <circle cx={C} cy={C} r={4.5} fill="var(--amber)" />
            </>
          )}
        </g>
      </svg>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

// Tiny per-agent glyph for the register table + leaderboard.
export function Sigil({ className = "" }: { className?: string }) {
  return (
    <svg className={`sigil ${className}`} viewBox="0 0 60 60" aria-hidden>
      <circle cx="30" cy="30" r="28" className="sig-outer" />
      <circle
        cx="30"
        cy="30"
        r="18"
        className="sig-mid"
        strokeDasharray="1.5 5"
      />
      <circle cx="30" cy="30" r="5" className="sig-core" />
      <circle cx="30" cy="8" r="2.4" className="sig-dot" />
      <circle cx="52" cy="34" r="2" className="sig-dot dim" />
    </svg>
  );
}
