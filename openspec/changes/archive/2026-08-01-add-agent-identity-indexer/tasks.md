## 1. Chain constants & ABI

- [x] 1.1 Add an Identity Registry ABI under `apps/indexer/abis/` covering `Registered`, `MetadataSet` (with the `string indexed` key plus its data copy), `URIUpdated`, ERC-721 `Transfer`, and UUPS `Upgraded` — event shapes traced to `docs/research/erc8004-anatomy.md` (topic0s recomputed via viem, all match the research doc)
- [x] 1.2 Confirm the Identity Registry address `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` resolves from `@observatory/shared` `ERC8004_MAINNET.identityRegistry`; use Base `startBlock: 41663783` (verified deployment block, ~2026-02-03)

## 2. Indexer (chain facts)

- [x] 2.1 Add the Identity Registry contract to `apps/indexer/ponder.config.ts` (address from shared, `startBlock: 41663783`, all identity events)
- [x] 2.2 Add chain-fact tables to `apps/indexer/ponder.schema.ts`: `agents` (`(chain_id, registry_address, agent_id)` identity, owner, agentURI, last-transfer ordinal), append-only `agent_metadata` (agent, key, value, block, logIndex), and append-only `agent_transfers` — chain facts only, no interpretation columns
- [x] 2.3 Implement deterministic handlers for `Registered`, `MetadataSet`, `URIUpdated`, `Transfer` (upserts handle mint/Registered ordering); `metadataKey` plaintext comes from event data via the ABI's non-indexed copy, not the keccak-hashed topic. Verified by ponder codegen + typecheck
- [x] 2.4 Extract the metadata/agentWallet decode into a pure, testable module (`agent-identity.ts`, no `ponder:*` imports) and unit-test it — robust to both 32-byte ABI-padded and 20-byte raw agentWallet value encodings. NOTE: a live Base `MetadataSet(agentWallet)` fixture was not obtainable (sparse Base ERC-8004 activity: 0 Registered in first ~300k blocks post-deploy; public-RPC archive/range limits) — real-log validation deferred to the operational sync
- [x] 2.5 Subscribe to the Identity Registry `Upgraded(address)` event; route it to an operator alert (grep-able `ALERT ... Upgraded` WARN from the handler, matching the log-based alert posture) before trusting later decoding

## 3. Views & enrichment (worker-owned)

- [x] 3.1 Add migration(s): `enrichment.agent_registration` (agent-keyed: name, description, image, services JSON, `x402Support`, active, fetched_at, source URI)
- [x] 3.2 Add migration: `views.v_agents` and a current-`agentWallet` view — latest `agentWallet` metadata per agent by `(block_number, log_index)`, treated as cleared after a later `Transfer`; guarded on the identity tables existing (verified: agent 2's wallet correctly cleared by a later transfer)
- [x] 3.3 Add migration: `views` identity↔payments join matching `lower(current_agentWallet)` against `lower(seller)` (earnings, strong) AND `lower(buyer)` (spend, best-effort) of `is_x402` rows in `views.v_x402_payments`, labeling the two sides distinctly (verified: agent 1 links as `earning`)
- [x] 3.4 Add migration: agent-count aggregate view (registered agents; agents linked to x402 activity) backing the API
- [x] 3.5 Verify migrations apply cleanly and idempotently against the local DB, with and without identity data present (both paths verified: guards skip cleanly when agents absent; full view chain builds with the agents fixture)

## 4. Registration-file enrichment job (worker)

- [x] 4.1 Implement an `agentURI` resolver supporting `https`, `ipfs://` (via a configurable gateway), and `data:` URIs, with size/time caps; pure parse of the registration JSON into the whitelisted fields — unit-tested
- [x] 4.2 Implement the worker job: for agents missing/stale registration, fetch + upsert into `enrichment.agent_registration`; bounded per run (50), retried on later runs, and never blocking indexing (soft-fail like facilitator-sync); wired into the daily job runner
- [x] 4.3 Unit-test soft-failure (unreachable/invalid `agentURI` returns null and continues) and the `https`/`ipfs`/`data` URI handling with a stubbed fetch

## 5. API & web

- [x] 5.1 Extend the `/stats` DTO/service with `agentsRegistered` and `agentsX402Linked`, read from the `views` agent-count aggregate (additive, non-breaking); update e2e tests on the mocked and real-DB lanes
- [x] 5.2 (Optional) Add a registered-agents cell to the `apps/web` stats strip

## 6. Verification & quality gates

- [x] 6.1 Trace every chain constant (Identity Registry address, `Registered`/`MetadataSet`/`URIUpdated`/`Upgraded` topic0s, `agentWallet` reserved key) to `docs/research/erc8004-anatomy.md`; also recorded the verified Base deployment block (41663783) in the research doc so the indexer startBlock is traceable
- [~] 6.2 Cross-check indexed agent counts against a public source (8004scan / agent0lab subgraph) — DEFERRED to the operational sync: Base ERC-8004 identity activity is sparse (0 Registered in first ~300k blocks post-deploy) and a full historical sync from block 41663783 isn't runnable in this environment; the join/counts are verified locally on the fixture (2 registered, 1 x402-linked) and by unit tests
- [x] 6.3 Add an agents fixture to `scripts/ci/seed.sql` mirroring the settlements fixture, so the join views and agent-count tests have data in the CI integration lane
- [x] 6.4 Run `pnpm --filter @observatory/indexer codegen`, then `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm format:check`, and `pnpm test:integration` against the local DB — all green
- [x] 6.5 Code-review pass invoking `spec-reviewer` (no violations across all 6 points) and `chain-reviewer` (9 constant groups verified; flagged the missing startBlock provenance — now recorded in the research doc). Cross-referenced the JS/SQL agentWallet decoders per the review
