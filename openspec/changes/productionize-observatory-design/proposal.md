## Why

The "night observatory field journal / Plate 8004" direction is prototyped, reviewed, and
merged (`design/*.html`), but the live app still wears the older, plainer styling. This change
brings that system into the real Next.js pages, wired to the live API — a **restyle**, not a
rebuild: data contracts, page behaviors, and API/data code are unchanged. It turns the
already-shipped functionality into the distinctive, memorable product the prototypes promised.

## What Changes

- **Port the shared design system** from `design/observatory.css` into `apps/web`: the
  ink/paper/phosphor/amber tokens + Fraunces / IBM Plex Mono (already loaded via `next/font`),
  plate framing, grain + scanline overlays, chips/buttons/ledger-table styles, staggered
  reveals, and the reusable **orbital motif** — as the app's `globals.css` plus small shared
  React components (`Nav`, `Footer`, an `OrbitalDial`/`Sigil` SVG). No new runtime dependencies.
- **Landing (`/`) → "First Light"**: the balanced two-column hero with the observatory
  instrument dial, a live **instruments** strip from the real `/stats` (x402 payments, USDC
  volume, agents registered), the two-column field guide (x402 / ERC-8004), a latest-observations
  teaser, and a specimen-of-the-day card linking to a real agent. The graceful-offline
  "calibrating" state is preserved.
- **The Register (`/agents`) → "The Catalogue"**: an illuminated top-earners leaderboard (from
  the real `/agents?sort=earnings`) plus the specimen index table with per-agent orbital sigils
  and sort tabs (earnings/recent), each row linking to a profile. Pagination and offline state
  preserved.
- **Agent dossier (`/agents/:id`) → "Plate 8004"**: the specimen hero with the rotating orbital
  service-constellation, the dossier/telemetry/services panels, and the recent-settlements
  ledger — all from the real `/agents/:id` profile. The 404/not-found and offline states are
  preserved.
- **Navigation**: add a "the register" link and a placeholder "the log" entry (a tasteful
  "coming soon" — the feed page needs the not-yet-built feed capability). "Dispatch" stays a
  non-functional placeholder.
- Everything responsive; motion honors `prefers-reduced-motion`; CI checks + build (OpenNext)
  stay green.

## Capabilities

### New Capabilities
<!-- None. -->

### Modified Capabilities
- `landing-page`: the **narrative structure** evolves to the "First Light" composition (hero +
  instrument dial, live instruments strip, field guide, observations teaser, specimen card),
  and the **visual-identity tokens** requirement expands into the full observatory system (plate
  framing, scanline overlay, the orbital motif, shared Nav/Footer/OrbitalDial components) reused
  across the landing and agent pages.

## Impact

- **`apps/web` only**: `globals.css` (design system), `layout.tsx` (fonts already present; add
  the shell/nav/footer), `app/page.tsx` (First Light), `app/agents/page.tsx` (Catalogue),
  `app/agents/[id]/page.tsx` (Plate 8004), new `app/components/` (Nav, Footer, OrbitalDial,
  Sigil), and the existing `ObservationLog` component (repurposed or replaced by the
  observations teaser).
- **No API, worker, or indexer changes**; no new endpoints; the `/stats`, `/agents`, and
  `/agents/:id` contracts and the `app/lib/agents.ts` client are unchanged (or extended only in
  a backward-compatible way for fields the pages already receive).
- **No new runtime dependencies** (dependency-discipline requirement preserved) — fonts via
  `next/font`, plain CSS, SVG for the orbitals.
- **Out of scope**: the Log/feed page (a separate feed capability), any richer leaderboard
  ranking backend (the list is leaderboard-lite via existing sort), and any data/all-time
  numbers (those come from the operational backfills).
