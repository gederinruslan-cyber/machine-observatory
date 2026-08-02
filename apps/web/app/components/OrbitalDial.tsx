// Observatory orbital dial — the recurring motif. Pure SVG + CSS animation
// (no client JS). Two modes: a hero instrument dial (with cardinal labels), and
// a service constellation (moons = an agent's services). Reduced-motion is
// handled in globals.css.
import type { ReactNode } from "react";

export interface OrbitalMoon {
  label: string;
}

const V = 400;
const C = V / 2;

interface Placed extends OrbitalMoon {
  x: number;
  y: number;
  right: boolean;
}

// Evenly place moons on a ring of radius R, starting at startDeg.
function onRing(items: OrbitalMoon[], R: number, startDeg: number): Placed[] {
  const n = items.length;
  return items.map((m, i) => {
    const a = ((startDeg + (360 / n) * i) * Math.PI) / 180;
    return {
      ...m,
      x: C + R * Math.cos(a),
      y: C + R * Math.sin(a),
      right: Math.cos(a) >= -0.01,
    };
  });
}

function Moon({ m }: { m: Placed }) {
  return (
    <g className="od-moon" transform={`translate(${m.x} ${m.y})`}>
      <circle className="halo" r={15} />
      <circle r={7} />
      <text x={m.right ? 12 : -12} y={4} textAnchor={m.right ? "start" : "end"}>
        {m.label}
      </text>
    </g>
  );
}

// Agent service-constellation — matches design/agent-dossier.html: two rings
// (inner + outer) of counter-rotating "moons", a phosphor dashed mid-ring, and
// an amber core. Reduced-motion handled in globals.css.
export function OrbitalDial({
  moons = [],
  coreLabel,
  className = "",
  caption,
}: {
  moons?: OrbitalMoon[];
  coreLabel?: string;
  className?: string;
  caption?: ReactNode;
}) {
  const half = Math.ceil(moons.length / 2);
  const inner = onRing(moons.slice(0, half), 72, 0); // starts at the right
  const outer = onRing(moons.slice(half), 168, -90); // starts at the top

  return (
    <figure className={`orbital ${className}`}>
      <svg
        viewBox={`0 0 ${V} ${V}`}
        role="img"
        aria-label="Agent service constellation"
      >
        <defs>
          <radialGradient id="od-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e2a65c" stopOpacity="0.55" />
            <stop offset="55%" stopColor="#0b0f16" stopOpacity="1" />
          </radialGradient>
          <radialGradient id="od-field" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#8ce99a" stopOpacity="0.1" />
            <stop offset="70%" stopColor="#8ce99a" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx={C} cy={C} r={196} fill="url(#od-field)" />
        <circle className="od-ring" cx={C} cy={C} r={72} />
        <circle className="od-ring dash" cx={C} cy={C} r={120} />
        <circle className="od-ring" cx={C} cy={C} r={168} />

        <g className="od-sweep">
          <line x1={C} y1={C} x2={C} y2={32} className="od-sweep-line" />
        </g>

        {inner.length > 0 && (
          <g className="spin">
            {inner.map((m, i) => (
              <Moon key={`i${i}`} m={m} />
            ))}
          </g>
        )}
        {outer.length > 0 && (
          <g className="spin rev">
            {outer.map((m, i) => (
              <Moon key={`o${i}`} m={m} />
            ))}
          </g>
        )}

        <g className="od-core-node">
          <circle
            cx={C}
            cy={C}
            r={30}
            fill="url(#od-core)"
            stroke="var(--amber)"
            strokeWidth={1.4}
          />
          {coreLabel && (
            <text x={C} y={C + 5} textAnchor="middle" className="od-core-label">
              {coreLabel}
            </text>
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
