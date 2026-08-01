## Context

The indexer records and classifies x402 settlements, but the payment graph is anonymous —
addresses, not agents. ERC-8004 provides the identity layer: an Identity Registry (ERC-721
"AgentIdentity") live on Base at the same CREATE2 address as every mainnet
(`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`, verified in `docs/research/erc8004-anatomy.md`).
The registry's reserved `agentWallet` metadata key is "the address where the agent receives
payments" — the standard on-chain link to the x402 `Transfer.to` (seller) we already classify.

This change indexes the Identity Registry and joins it to payments. Binding constraints (from
`openspec/specs/architecture` and the two shipped changes):

- **Deterministic handlers** — no HTTP/LLM/clock in Ponder; the registration-file fetch is
  worker-only.
- **Two schema domains** — chain facts are Ponder-owned; `agentWallet`-current, the
  identity↔payments join, and agent counts are `views`/derived; registration JSON is
  `enrichment`.
- **Chain-agnostic keys** — agents keyed `(chain_id, registry_address, agent_id)`.
- **ERC-8004 registry indexing safety** — subscribe to UUPS `Upgraded`; gate the Validation
  Registry off on Base (unactivated placeholder there).
- **Read-only API over the `views` schema.**
- Chain constants trace to `docs/research/erc8004-anatomy.md`.

## Goals / Non-Goals

**Goals:**

- Index Identity Registry `Registered`, `MetadataSet`, `URIUpdated`, ERC-721 `Transfer`, and
  UUPS `Upgraded` into chain-fact tables, deterministically.
- A current-`agentWallet` derived view (latest value, cleared on NFT transfer).
- A `views` identity↔payments join attributing x402 activity to named agents.
- Worker enrichment fetching `agentURI` → registration JSON into `enrichment`, failing soft.
- `/stats` extended with registered-agent and x402-linked-agent counts.

**Non-Goals:**

- Reputation Registry indexing/scoring and the Validation Registry (gated off; follow-ups).
- The agent profile page and its dedicated API endpoints (the next change).
- Cross-chain identity indexing (Base only now; keys are already chain-agnostic).
- Resolving `agentWallet` EIP-712/ERC-1271 `setAgentWallet` signatures on-chain — we index the
  resulting `MetadataSet(agentWallet, ...)` events, not the signature path.

## Decisions

### 0. Real-data note: empty/short agentWallet writes clear the wallet

Verified against real Base agents (60,221 registered as of 2026-08-01): some agents
write `agentWallet` and later overwrite it with an empty `0x` value. The current-wallet
view therefore extracts an address only when the latest write carries a full 20-byte
(≥42-hex) tail; a short/empty latest write yields NULL (cleared), matching
`parseAgentWalletValue`. Without this guard the naive `'0x' || right(value,40)` produced
malformed `0x0x…` wallets.

### 1. Metadata as an append-only event log; current-`agentWallet` as a view

`MetadataSet` is indexed as immutable append-only chain-fact rows (agent, key, value, block,
logIndex). "Current `agentWallet`" is a derived view taking the latest row per agent by
`(block_number, log_index)`, invalidated by a later `Transfer`. This keeps the chain-fact layer
a faithful event log and puts the "what is it now" interpretation in a view — same discipline as
`is_x402`. *Alternative rejected:* mutating an agent row's `agentWallet` column in the handler —
it bakes interpretation into chain facts and makes re-orgs / replays lossy.

### 2. `string indexed` decoded from data, not topics

`Registered` and `MetadataSet` carry `string indexed` params (`agentURI` is a normal string;
`metadataKey`/`tag1` are indexed). An indexed string in a topic is only its keccak hash, with
the plaintext duplicated in the event `data`. Handlers therefore read those values from `data`.
The ABI in `abis/` encodes both the indexed hash and the data copy so viem/Ponder decode yields
the plaintext. This is the ERC-8004 gotcha called out in the research doc.

### 3. Identity↔payments join keyed on `agentWallet` = settlement address

The join view matches `lower(current_agentWallet)` against both `lower(seller)` and `lower(buyer)`
of the `is_x402` rows in `views.v_x402_payments`. `agentWallet` is the receiving address, so
seller-side attribution (earnings) is the strong link; **buyer-side attribution is in scope for
v1** but is best-effort — an agent may pay from an address other than its `agentWallet`, so
buyer-side coverage is a lower bound and the join labels the two sides distinctly (earnings vs.
spend). Addresses are compared lowercased, consistent with the facilitator-join convention.
*Alternative considered for a stronger buyer link:* off-chain `proofOfPayment` in feedback files
gives an exact tx-level join, but that is reputation-file territory — deferred with the
Reputation Registry; it would later augment (not replace) the `agentWallet`-based buyer join.

### 4. Registration-file fetch is a soft-failing worker job

A worker job resolves `agentURI` (`https`, `ipfs://` via a gateway, `data:` inline) to JSON and
upserts into `enrichment.agent_registration`. It is rate-limited, retried on later runs, and
never blocks indexing — chain facts are the source of truth; the file is decoration. Mirrors the
facilitator-sync / commerce-class soft-failure posture. IPFS gateway base URL is env-configurable
(swappable, no hard dependency).

### 5. Additive `/stats` extension

`/stats` gains `agentsRegistered` and `agentsX402Linked` (read from a new `views` aggregate).
Additive and non-breaking — unlike the x402 change, no field is removed — so the web update is
optional. Agent *profiles* (per-agent reads) are intentionally deferred to the next change so
this one stays an indexing+join slice.

### 6. Reorg & registry-singleton posture

Ponder handles reorgs for the chain-fact tables. Registries are expected singletons per chain
but permissionless to redeploy; keying by `registry_address` (not just `agent_id`) means a
second deployment is additive, not a collision. Only the canonical
`0x8004A169…` registry is configured now.

## Risks / Trade-offs

- **`string indexed` decoded wrong** (hash vs. plaintext) → mitigated by decoding from `data`
  and a unit test asserting a known `MetadataSet` decodes the plaintext key, using a real Base
  Identity Registry log fixture (the "agrees with reality" bar, as with the calldata fixtures).
- **`agentWallet` staleness / transfer-clear missed** → the current-wallet view explicitly
  orders by `(block_number, log_index)` and joins against the latest `Transfer`; covered by a
  view-level test with set→transfer→set sequences.
- **Weak buyer-side attribution** (agents pay from arbitrary addresses) → scope buyer attribution
  as best-effort; seller attribution via `agentWallet` is the reliable one and is what earnings
  leaderboards will use.
- **IPFS/HTTPS fetch flakiness or hostile payloads** → soft-fail + retry, size/time caps on the
  fetch, and store only the whitelisted fields; never let enrichment failure touch indexing.
- **Validation Registry placeholder on Base** → not configured at all this change; the research
  doc confirms its Base proxy is an unactivated MinimalUUPS.
- **UUPS upgrade changes the ABI mid-history** → subscribe to `Upgraded` and alert; ABI
  versioning is handled operationally on alert, not silently.

## Migration Plan

1. Add the Identity Registry ABI (`apps/indexer/abis/`) and contract config in `ponder.config.ts`
   (address from `@observatory/shared` `ERC8004_MAINNET`; `startBlock: 41663783`, the registry's
   verified Base deployment block, ~2026-02-03). Add chain-fact tables to `ponder.schema.ts` and
   deterministic handlers. Verify decode against real Base logs.
2. Add worker migration(s): `enrichment.agent_registration`; `views` additions
   (`v_agents`, current-`agentWallet`, identity↔payments join, agent-count aggregate). Guarded on
   the identity tables existing, like the classification views.
3. Add the worker registration-file fetch job + the Identity Registry `Upgraded` alert path;
   schedule alongside existing jobs.
4. Extend the API `/stats` DTO/service with agent counts (additive) + e2e tests (mocked + real
   DB lanes). Optionally add a web stats-strip cell.
5. Update CI: the integration lane already applies `apps/worker/migrations/*.sql`; add an agents
   fixture to `scripts/ci/seed.sql` (mirroring the settlements fixture) so the join views and
   agent-count tests have data. Rollback: identity tables/views are additive; the API agent
   fields can be reverted without touching x402 behavior.

## Resolved

- **Identity Registry `startBlock` on Base = `41663783`** (~2026-02-03) — the registry's actual
  deployment block, verified by `eth_getCode` binary search on Base (empty at 41663782, code at
  41663783). This is the indexer `startBlock`.
- **Buyer-side attribution is in scope for v1** — the identity↔payments join attributes both
  seller (earnings, strong) and buyer (spend, best-effort) via `agentWallet`.

## Open Questions

- **IPFS gateway** — which gateway (and rate/caching policy) the registration-file fetch uses.
- **agentURI `data:` size cap** — the max inline registration payload we accept before treating
  it as malformed.
