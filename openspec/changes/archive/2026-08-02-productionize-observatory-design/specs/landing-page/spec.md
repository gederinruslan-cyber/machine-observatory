## MODIFIED Requirements

### Requirement: Landing page narrative structure

The home page SHALL present, in order: a masthead navigation; a two-column hero pairing the
product thesis with an observatory instrument dial; a live instruments strip; a protocol field
guide (x402 and ERC-8004); a dated chronicle of ecosystem milestones; an ecosystem-figures band
(labeled as third-party-reported, distinct from the index stats); a latest-observations teaser;
and a specimen-of-the-day card linking to a real agent; closing with a footer stamp. The
navigation SHALL include a link to the agents register and a placeholder entry for the
not-yet-built log. (The field guide, chronicle, and ecosystem-figures sections are retained from
their own landing-page requirements, restyled to the observatory system.)

#### Scenario: First visit

- **WHEN** a visitor loads /
- **THEN** the thesis, the instrument dial, and the live instruments strip are visible on a
  desktop viewport as one composed screen without large empty regions

#### Scenario: Register is reachable from the landing

- **WHEN** a visitor uses the masthead navigation
- **THEN** they can navigate to the agents register, and the "log" entry is present but marked
  as coming soon rather than linking to a broken page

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
