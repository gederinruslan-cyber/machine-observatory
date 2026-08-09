## MODIFIED Requirements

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
