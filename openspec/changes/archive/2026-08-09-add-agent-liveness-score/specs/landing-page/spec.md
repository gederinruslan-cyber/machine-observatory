## ADDED Requirements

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
