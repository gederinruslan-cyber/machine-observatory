## 1. Views (worker-owned)

- [x] 1.1 Add migration `011_v_agent_activity.sql`: `views.v_agent_activity` — per-agent rollup over `views.v_agent_payments` grouped by `agent_key`/`agent_id`: earning count + USDC-atomic volume and spend count + volume; guarded on `views.v_agent_payments` existing (DO-block, like 008–010)
- [x] 1.2 Add migration `012_v_agent_list.sql`: `views.v_agent_list` — `views.v_agents` LEFT JOIN `views.v_agent_activity`, COALESCE activity to zero, exposing agent_id, name, agent_wallet, active, created_block, earning_count, earning_volume (list/sort source); guarded on `views.v_agents` existing
- [x] 1.3 Verify migrations apply cleanly + idempotently against the local DB, with and without agent data (guards skip cleanly when absent; views build with the fixture)

## 2. API — shared + list endpoint

- [x] 2.1 Extract `atomicToUsd` into `apps/api/src/usd.ts`; repoint `stats.service.ts` to import it (no behavior change)
- [x] 2.2 Add drizzle schema mappings for `views.v_agent_list`, `views.v_agent_activity`, and the per-agent recent-settlements read over `views.v_agent_payments` (read-only, views schema only)
- [x] 2.3 Add `AgentListItemDto` and the `agents` service `list({ limit, offset, sort })`: clamp limit to a hard max (100, default 50), `sort ∈ {earnings, recent}` (default earnings desc, tie-broken by agent_id), map volumes via `atomicToUsd`
- [x] 2.4 Add `AgentsController` `GET /agents` (query: limit/offset/sort) returning the list; wire the module into `AppModule`

## 3. API — profile endpoint

- [x] 3.1 Add `AgentProfileDto` (identity + registration + activity totals + bounded recent settlements) and the service `profile(agentId)`: one `v_agents` read (404 if absent), its `v_agent_activity` rollup (COALESCE zeros), and `LIMIT 25` recent `v_agent_payments` ordered by block_timestamp desc
- [x] 3.2 Add `GET /agents/:id` returning the profile; respond 404 (NotFoundException) for an unknown agent id
- [x] 3.3 Handle the no-registration case (identity + activity present, registration fields null)

## 4. Web

- [x] 4.1 Add a typed API client `apps/web/app/lib/agents.ts` for `GET /agents` and `GET /agents/:id` with shape validation and the landing-page fetch pattern (`no-store`, short timeout, try/catch → null)
- [x] 4.2 Add the agents index page `apps/web/app/agents/page.tsx`: list/table of agents (name, wallet, earnings, active) linking to profiles; landing-page visual identity; graceful offline state
- [x] 4.3 Add the agent profile page `apps/web/app/agents/[id]/page.tsx`: render identity, registration (name/description/image/services/x402Support/active), and x402 earnings/spend + recent settlements; `notFound()` for unknown agent; offline state
- [x] 4.4 Add a link into the agents index from the landing page (e.g. masthead/nav or a pillar CTA), consistent with existing nav

## 5. Fixtures, tests, quality gates

- [x] 5.1 Extend `scripts/ci/seed-agents.sql`: give an agent both an `earning` and a `spend` link (facilitator wallet + settlements + agentWallet match) so the rollup/list/profile have non-trivial data in CI
- [x] 5.2 Add API e2e tests (mocked + real-DB lanes): `/agents` pagination + both sorts + limit clamp; `/agents/:id` populated profile; unknown-agent 404; agent-without-registration
- [x] 5.3 Trace any constants used; confirm the API reads only the `views` schema (no chain-fact reads) and volumes are BigInt-safe strings
- [x] 5.4 Run `pnpm --filter @observatory/indexer codegen`, then `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format:check`, and `pnpm test:integration` against the local DB — all green; `pnpm build` (Nest + Next) green
- [x] 5.5 Code-review pass invoking `spec-reviewer` (read-only API over views, two schema domains, no chain-fact reads) and `chain-reviewer` (any hex/constants) on the diff
