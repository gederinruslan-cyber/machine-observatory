## Context

`design/observatory.css` + the four `design/*.html` prototypes define an approved visual
direction ("night observatory field journal / Plate 8004"). The live `apps/web` renders the same
data through plainer styling. The API contracts are stable and already consumed:
`app/page.tsx` fetches `/stats` (returns `x402Payments`, `x402VolumeUsd`, `agentsRegistered`,
…); `app/lib/agents.ts` fetches `/agents` (list) and `/agents/:id` (profile with identity,
registration incl. `services`, activity, recent settlements). All web pages are **server
components** with a resilient fetch (`no-store`, short timeout, try/catch → offline state); the
profile uses `notFound()` for unknown ids. Fonts already load via `next/font` in `layout.tsx`.

This is a restyle: reuse those clients and behaviors, swap the presentation.

Binding constraints from the landing-page spec (mostly unchanged): honest live data + graceful
degradation, dependency discipline (no UI/animation libraries; fonts via next/font; minimal
client JS), a field guide consistent with `docs/research/`, a dated chronicle of real events, and
ecosystem figures visibly separated from index figures — all retained, restyled.

## Goals / Non-Goals

**Goals:**

- One design layer in `apps/web/app/globals.css` (ported tokens + shared styles) + a few shared
  server components (`Nav`, `Footer`, `OrbitalDial`, `Sigil`).
- Restyle `/` (First Light), `/agents` (The Catalogue), `/agents/[id]` (Plate 8004) against the
  existing API clients, preserving offline / not-found / reduced-motion behavior.
- Retain field guide, chronicle, and ecosystem-figures sections (restyled).
- No new runtime dependencies; CI checks + OpenNext build stay green.

**Non-Goals:**

- The Log/feed page (needs the feed capability) — a placeholder nav entry only.
- Any new API endpoint, ranking backend, or data/all-time numbers (those are the operational
  backfills). "Dispatch" stays a placeholder.
- Client-side interactivity beyond what already exists — sorts/tabs are server-rendered links.

## Decisions

### 1. globals.css is the single design layer; prototype CSS is the source

Port `design/observatory.css` into `apps/web/app/globals.css` (tokens, plate framing, grain +
scanline overlays, chips/buttons/ledger tables, reveals, orbital keyframes, responsive rules).
The prototypes stay as the untouched reference. Page-specific layout (hero grid, catalogue table,
dossier panels) lives in each page via CSS modules or scoped classes in globals.css. *Alternative
rejected:* a CSS-in-JS or UI-kit dependency — violates the dependency-discipline requirement.

### 2. Shared pieces are server components; motion is CSS-only

`Nav`, `Footer`, `OrbitalDial` (the hero/dossier dial), and `Sigil` (the per-agent glyph) are
pure presentational **server** components — all animation is CSS (`@keyframes` + reveals gated by
`prefers-reduced-motion`), so no `"use client"` is needed. This keeps the "interactivity limited
to minimal client JS" discipline. `OrbitalDial`/`Sigil` render inline SVG parameterized by props
(size, label, service count), reused on the landing hero, the register sigils, and the dossier
constellation. *Alternative rejected:* a client-side animation library — unnecessary and a new
dep.

### 3. Sorting/pagination stay server-rendered via query params

The Register's sort tabs are `<Link href="/agents?sort=earnings">` / `?sort=recent`; the page
reads `searchParams` server-side and calls the existing `fetchAgents(sort, limit, offset)`. No
client state, no new client component. The leaderboard is the first 3 of the earnings-sorted
list; the table is the list. Pagination uses `?offset=` links. Matches the existing agent-profile
page requirements (list, offline) with zero contract change.

### 4. First Light composes existing data + retained sections

The landing keeps its data sources and required sections, restyled:

- Hero: thesis + `OrbitalDial`.
- Instruments strip: the real `/stats` (`x402Payments`, `x402VolumeUsd` → compact USD,
  `agentsRegistered`), with the existing "calibrating" offline fallback.
- Field guide (x402 / ERC-8004), chronicle (dated real milestones), ecosystem-figures band
  (attribution-labeled) — retained from their requirements, restyled to the observatory system.
- Latest-observations teaser: the existing `ObservationLog` content, kept labeled as
  observatory-log samples (honest-data requirement).
- Specimen-of-the-day card: fetch `/agents?sort=earnings&limit=1` and link to that real agent;
  render nothing/graceful text if none.

### 5. Plate 8004 dossier builds the constellation from real services

The dossier reads the real profile and renders: the specimen hero + an `OrbitalDial` whose
orbiting "moons" come from `registration.services` (name/endpoint), the dossier panel (wallet,
owner, registry, token id), the telemetry panel (earnings/spend USD + counts), the services
panel, and the recent-settlements `ledger`. `notFound()` and the offline state are preserved. If
`services` is empty the constellation renders the core with no moons.

### 6. Honest data preserved

Live index figures (from `/stats`, `/agents`) stay visually distinct from ecosystem-reported
figures (the ecosystem band keeps its attribution note). No fabricated live numbers; the
observations teaser stays labeled as samples until the feed capability exists. Where a value is
absent (empty DB, offline), the calibrating/empty states show — never an error.

## Risks / Trade-offs

- **The landing grows long** (hero + instruments + guide + chronicle + ecosystem + observations +
  specimen) → acceptable; anchor nav lets visitors jump; the required sections must stay.
- **Per-agent sigils on a large table** → the `Sigil` SVG is tiny and static (one CSS animation
  class); fine at page sizes (≤100 rows). If it ever bites, drop animation on table sigils.
- **Grain + scanline overlays over the whole viewport** → pure CSS (a fixed pseudo-element +
  repeating-gradient); negligible cost; already proven in the prototypes.
- **Reduced-motion coverage** → a single `@media (prefers-reduced-motion: reduce)` block disables
  spin/pulse/reveal, ported verbatim from the prototype; verify it covers the new dials.
- **OpenNext build** → server components + CSS only; no runtime deps added, so the Cloudflare
  bundle is unaffected.

## Migration Plan

1. Port `design/observatory.css` into `apps/web/app/globals.css`; keep the existing tokens that
   overlap. Add the shared components (`Nav`, `Footer`, `OrbitalDial`, `Sigil`) under
   `app/components/`.
2. Update `layout.tsx` only if needed (fonts already present); render the `Nav`/shell where
   appropriate (per-page, since sections differ).
3. Restyle `app/page.tsx` (First Light), retaining field guide/chronicle/ecosystem/observations.
4. Restyle `app/agents/page.tsx` (Catalogue: leaderboard + table + server sort tabs).
5. Restyle `app/agents/[id]/page.tsx` (Plate 8004) from the real profile.
6. Verify: `pnpm lint`, `typecheck`, `format:check`, `pnpm test`, and `pnpm --filter web build`
   (OpenNext) green; run the app locally against the real API and eyeball all three pages incl.
   offline and not-found states.
7. Rollback: presentation-only; reverting the web files restores the prior styling with no data
   impact.

## Open Questions

- **ObservationLog**: repurpose the existing client component for the teaser, or inline static
  server-rendered samples? Default: keep it minimal and server-rendered unless it already needs
  client behavior.
- **CSS modules vs scoped classes in globals.css** for page-specific layout — pick per page during
  implementation; both satisfy dependency discipline.
