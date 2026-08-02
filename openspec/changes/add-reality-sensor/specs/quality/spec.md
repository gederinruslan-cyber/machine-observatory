## ADDED Requirements

### Requirement: Reality-sensor CI job
CI SHALL run the reality-sensor eval in a dedicated job that is separate from the three
PR-blocking lanes (checks, build, integration). The job SHALL run on a schedule (at least
daily) and SHALL be triggerable on demand (workflow dispatch). It SHALL reuse the existing
Postgres 16 service container and `scripts/ci/` seed path, load the golden-range fixture,
run the eval, and fail the job when any aggregate drifts outside tolerance, surfacing the
measured-vs-reference report in the job output. Because live-reality drift is an audit signal
rather than a property of a single pull request, this job SHALL NOT be added to the set of
lanes required to merge a pull request.

#### Scenario: Scheduled run detects drift
- **WHEN** the scheduled reality-sensor job runs and an aggregate has drifted outside
  tolerance
- **THEN** the job fails and its output shows the measured-vs-reference comparison naming the
  drifted metric

#### Scenario: On-demand run
- **WHEN** a maintainer dispatches the reality-sensor job manually
- **THEN** it runs the eval against the golden-range fixture and reports pass/fail without
  requiring an open pull request

#### Scenario: Not a merge gate
- **WHEN** a pull request is evaluated for mergeability
- **THEN** the three lanes (checks, build, integration) remain the required gates and the
  reality-sensor job is not among the required-to-merge checks
