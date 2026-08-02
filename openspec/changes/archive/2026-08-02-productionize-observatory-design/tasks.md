## 1. Shared design system

- [x] 1.1 Port `design/observatory.css` into `apps/web/app/globals.css`: tokens (ink/paper/phosphor/amber, serif/mono vars), plate framing, grain + scanline overlays, chips/buttons, ledger table, kicker/section-h/utilities, reveal keyframes, orbital `spin` keyframes, and the responsive rules — reconciled with the existing globals tokens
- [x] 1.2 Add `app/components/Nav.tsx` (server): masthead brand + links (the register, the log = coming-soon, field guide anchor) + a placeholder Dispatch CTA; active-state prop
- [x] 1.3 Add `app/components/Footer.tsx` (server): the hairline footer + rotated ink stamp, prop-driven label
- [x] 1.4 Add `app/components/OrbitalDial.tsx` (server): inline-SVG observatory dial parameterized by size + optional labelled "moons" (services), CSS-animated (reduced-motion aware); and `app/components/Sigil.tsx` (small per-agent glyph)
- [x] 1.5 Confirm no new runtime dependency is added (fonts via next/font, plain CSS, inline SVG)

## 2. Landing → First Light

- [x] 2.1 Restyle `app/page.tsx` hero into the balanced two-column layout (thesis + `OrbitalDial`), preserving the server-side `/stats` fetch
- [x] 2.2 Instruments strip from the real `/stats` (x402 payments, USDC volume compact, agents registered) with the existing "calibrating" offline fallback
- [x] 2.3 Retain + restyle the field guide (x402/ERC-8004), the chronicle (dated real milestones), and the ecosystem-figures band (attribution-labeled, distinct from index stats)
- [x] 2.4 Latest-observations teaser (existing `ObservationLog` content, kept labeled as samples) + a specimen-of-the-day card fetched from `/agents?sort=earnings&limit=1`, linking to that real agent (graceful when none)
- [x] 2.5 Slim anchor nav to the major sections; usable at mobile widths

## 3. The Register → The Catalogue

- [x] 3.1 Restyle `app/agents/page.tsx`: illuminated top-3 leaderboard from the earnings-sorted list (feature plates with sigils + earnings)
- [x] 3.2 Specimen index table with per-agent `Sigil`, name/wallet/earnings/status, each row linking to `/agents/[id]`
- [x] 3.3 Server-rendered sort tabs via `searchParams` (`?sort=earnings|recent`) + `?offset=` pagination links — no new client component; preserve the offline state

## 4. Agent dossier → Plate 8004

- [x] 4.1 Restyle `app/agents/[id]/page.tsx`: specimen hero + `OrbitalDial` whose moons are the agent's `registration.services`
- [x] 4.2 Dossier panel (wallet/owner/registry/token id), telemetry panel (earnings/spend USD + counts), services panel — all from the real profile
- [x] 4.3 Recent-settlements `ledger` from the profile; preserve `notFound()` for unknown ids and the offline state; empty-activity and no-registration states render cleanly

## 5. Verification & quality gates

- [x] 5.1 Every protocol claim in the field guide + every chronicle entry stays consistent with `docs/research/` (no invented events); ecosystem figures remain attribution-labeled and distinct from index figures
- [x] 5.2 Reduced-motion: confirm `prefers-reduced-motion` disables spin/pulse/reveal across the dials and pages; confirm responsive at mobile widths
- [x] 5.3 Run the app locally against the real API; eyeball all three pages incl. the offline "calibrating" state and the unknown-agent not-found state (screenshots)
- [x] 5.4 `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm test`, and `pnpm --filter @observatory/web build` (OpenNext) — all green; confirm `package.json` gained no runtime deps
- [x] 5.5 Code-review pass invoking `spec-reviewer` (landing-page narrative/visual-identity/honest-data/dependency-discipline conformance; agent pages unchanged in behavior; no API/data change) and `chain-reviewer` (any hex/addresses/blocks in restyled copy trace to docs/research)
