# landing-page Specification

## Purpose
TBD - created by archiving change add-landing-page. Update Purpose after archive.
## Requirements
### Requirement: Landing page narrative structure
The home page SHALL present, in order: a masthead navigation; a two-column hero pairing the
product thesis with an observatory instrument dial; a live instruments strip; a protocol field
guide (x402 and ERC-8004); a dated chronicle of ecosystem milestones; an ecosystem-figures band
(labeled as third-party-reported, distinct from the index stats); a latest-observations teaser;
and a specimen-of-the-day card linking to a real agent; closing with a footer stamp. The
navigation SHALL include a link to the agents register and an active link to the log (`/feed`).

#### Scenario: First visit
- **WHEN** a visitor loads /
- **THEN** the thesis, the instrument dial, and the live instruments strip are visible on a
  desktop viewport as one composed screen without large empty regions

#### Scenario: Register is reachable from the landing
- **WHEN** a visitor uses the masthead navigation
- **THEN** they can navigate to the agents register, and the "log" entry links to `/feed`

#### Scenario: Log is reachable from the landing
- **WHEN** a visitor uses the masthead navigation
- **THEN** the "log" entry navigates to The Log page rather than being a coming-soon placeholder

### Requirement: Honest live data with graceful degradation
The stats strip SHALL render server-side from the API /stats endpoint. When the API is
unreachable the page SHALL still render fully, replacing live numbers with a calibrating
state. The latest-observations teaser SHALL be sourced server-side from the real /feed
endpoint (not a live websocket); when the feed is empty or unreachable it SHALL fall back to a
calibrating/empty state rather than presenting fabricated entries.

#### Scenario: API offline
- **WHEN** /stats is unreachable at render time
- **THEN** the page renders completely with a "calibrating" stats state and no error

#### Scenario: Feed offline or empty
- **WHEN** /feed is unreachable or returns no observations at render time
- **THEN** the observations teaser renders a calibrating/empty state rather than an error or
  fabricated entries

### Requirement: Visual identity tokens
The visual identity — the ink/paper/phosphor/amber palette, Fraunces + IBM Plex Mono via
next/font, grain and scanline overlays, plate framing, hairline motifs, and a reusable orbital
motif — SHALL be defined as CSS variables and shared styles in globals.css, and SHALL be reused
across the landing and agent pages through shared components (a masthead navigation, a footer
stamp, and an orbital dial/sigil). Motion SHALL respect prefers-reduced-motion.

#### Scenario: Reduced motion
- **WHEN** the visitor has prefers-reduced-motion set
- **THEN** orbital rotation, pulsing, and reveal animations are disabled

#### Scenario: Shared identity across pages
- **WHEN** the landing page and the agent register/dossier pages are rendered
- **THEN** they share the same tokens and components (navigation, footer, orbital motif) rather
  than each defining its own divergent styling

### Requirement: Dependency discipline
The landing page SHALL add no UI-kit or animation-library dependencies; fonts load via
next/font (build-time, self-hosted) and interactivity is limited to one small client
component.

#### Scenario: Bundle review
- **WHEN** the change is reviewed
- **THEN** package.json gains no new runtime dependencies

### Requirement: Protocol field guide
The landing page SHALL include a field-guide section explaining x402 and ERC-8004 in
plain language with visual flow aids. Every protocol claim SHALL be consistent with
docs/research/ ground truth.

#### Scenario: Newcomer comprehension
- **WHEN** a visitor with no x402/ERC-8004 knowledge reads the field guide
- **THEN** they can state what each protocol does and how the two connect (identity ↔
  payments)

### Requirement: Chronicle of real events
The landing page SHALL include a dated timeline of ecosystem milestones. Every entry
SHALL be a real, verifiable event; no invented news. The observatory's own launch MAY
appear as the latest entry.

#### Scenario: Fact check
- **WHEN** any chronicle entry is checked against public sources or docs/research/
- **THEN** the date and claim hold

### Requirement: Ecosystem figures separated from index figures
Ecosystem-level numbers (reported by third parties) SHALL be visually and verbally
distinguished from the observatory's own index stats, with an attribution note.

#### Scenario: No number collisions
- **WHEN** ecosystem figures and index figures appear on the same page
- **THEN** each is labeled with its source scope and no two figures appear to contradict

### Requirement: Anchor navigation
A slim navigation SHALL provide anchor links to the major sections and remain usable
at mobile widths.

#### Scenario: Jump to section
- **WHEN** a visitor clicks a nav anchor
- **THEN** the page scrolls to that section

### Requirement: Liveness breakdown as an index figure

The landing page stats surface SHALL display the agent liveness breakdown (the functional
share and per-tier counts, e.g. "X of Y registered agents are functional") sourced from the
same single breakdown the API serves, labeled as an observatory index figure (our methodology)
and kept distinct from ecosystem figures per the existing separation requirement. When the
breakdown is unavailable or empty the surface SHALL degrade to the calibrating state, never a
fabricated number.

#### Scenario: Functional share on the landing page

- **WHEN** a visitor loads / while liveness data exists
- **THEN** the stats surface shows the functional share derived from the breakdown counts,
  labeled as an index figure

#### Scenario: Breakdown unavailable

- **WHEN** the breakdown view is empty or the API is unreachable
- **THEN** the liveness figure renders the calibrating state instead of a number
