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

// The hero instrument dial — matches design/index.html exactly (viewBox 500,
// gauge bezel, drifting star fields, cardinal labels, breathing core). Pure SVG
// + CSS animation; reduced-motion handled in globals.css.
export function HeroDial() {
  return (
    <figure className="orbital hero-orbit">
      <svg
        viewBox="0 0 500 500"
        role="img"
        aria-label="Observatory instrument dial"
      >
        <defs>
          <radialGradient id="hd-field" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#8ce99a" stopOpacity="0.1" />
            <stop offset="68%" stopColor="#8ce99a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hd-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e2a65c" stopOpacity="0.5" />
            <stop offset="60%" stopColor="#0b0f16" stopOpacity="1" />
          </radialGradient>
        </defs>

        <circle cx="250" cy="250" r="250" fill="url(#hd-field)" />
        <circle
          cx="250"
          cy="250"
          r="244"
          fill="none"
          stroke="rgba(233,226,208,0.16)"
          strokeWidth="1"
          strokeDasharray="1.5 10.5"
        />
        <circle
          cx="250"
          cy="250"
          r="210"
          fill="none"
          stroke="var(--hairline)"
        />
        <circle
          cx="250"
          cy="250"
          r="150"
          fill="none"
          stroke="rgba(140,233,154,0.24)"
          strokeDasharray="2 8"
        />
        <circle cx="250" cy="250" r="88" fill="none" stroke="var(--hairline)" />

        <g className="od-dial">
          <text x="250" y="20" textAnchor="middle">
            X · 402
          </text>
          <text x="250" y="490" textAnchor="middle">
            ERC · 8004
          </text>
          <text x="486" y="254" textAnchor="end" className="am">
            BASE
          </text>
          <text x="14" y="254" textAnchor="start">
            USDC
          </text>
        </g>

        <g className="hd-sweep">
          <line
            x1="250"
            y1="250"
            x2="250"
            y2="40"
            stroke="#8ce99a"
            strokeWidth="1"
            opacity="0.22"
          />
        </g>

        <g className="hd-spin" fill="none">
          <circle cx="250" cy="100" r="4.5" fill="#8ce99a" />
          <circle cx="400" cy="250" r="3" fill="#e2a65c" />
          <circle cx="250" cy="460" r="2.6" fill="#e9e2d0" opacity="0.55" />
          <circle cx="103" cy="303" r="6" stroke="#e2a65c" />
        </g>
        <g className="hd-spin rev">
          <circle cx="250" cy="40" r="3" fill="#8ce99a" opacity="0.8" />
          <circle cx="112" cy="188" r="2.4" fill="#8ce99a" />
          <circle cx="392" cy="360" r="3.4" fill="#e9e2d0" opacity="0.5" />
        </g>

        <g className="hd-core">
          <circle cx="250" cy="250" r="44" fill="url(#hd-core)" />
          <circle
            cx="250"
            cy="250"
            r="30"
            fill="none"
            stroke="var(--amber)"
            strokeWidth="1.3"
          />
          <line
            x1="250"
            y1="234"
            x2="250"
            y2="266"
            stroke="rgba(226,166,92,0.55)"
            strokeWidth="1"
          />
          <line
            x1="234"
            y1="250"
            x2="266"
            y2="250"
            stroke="rgba(226,166,92,0.55)"
            strokeWidth="1"
          />
          <circle cx="250" cy="250" r="4.5" fill="var(--amber)" />
        </g>
      </svg>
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
