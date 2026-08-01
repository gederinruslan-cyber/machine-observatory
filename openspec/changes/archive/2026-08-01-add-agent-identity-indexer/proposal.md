## Why

We now classify x402 payments, but they are payments between anonymous addresses — the
observatory still has no *agents*. The entire differentiator ("who, what, and why is this
interesting") requires ERC-8004 identities: without them there are no profiles, no named feed,
no leaderboards. ERC-8004 is live on Base with a verified, stable Identity Registry, and it
exposes a reserved `agentWallet` metadata key that is the on-chain link from an agent to the
x402 `Transfer.to` addresses we already index. This change indexes agent identities and joins
them to payment behavior — the bridge that turns "1,496 payments between addresses" into
"payments between named agents" and unblocks the agent profile.

## What Changes

- **Index the ERC-8004 Identity Registry on Base** (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`)
  into Ponder chain-fact tables: `Registered`, `MetadataSet`, `URIUpdated`, and ERC-721
  `Transfer` (ownership; an NFT transfer clears `agentWallet`). Agents are keyed by
  `(chain_id, registry_address, agent_id)` per the architecture's chain-agnostic rule.
  Handlers stay deterministic; `string indexed` params are decoded from event data (topics
  carry only their keccak hash).
- **Track the `agentWallet` reserved metadata key** as the canonical identity↔payments link,
  reflecting the current wallet per agent (respecting clears on transfer) as a derived view.
- **Identity↔payments join view** in the `views` schema linking each agent's `agentWallet` to
  the x402 `seller`/`buyer` addresses from the classification views — the join that attributes
  x402 earnings/spend to a named agent.
- **Registration-file enrichment (worker):** fetch `agentURI` → JSON (https / ipfs:// / data:)
  into the `enrichment` schema (name, description, image, services[], `x402Support`, active),
  keyed by agent; failures degrade gracefully and never block indexing.
- **UUPS upgrade safety:** subscribe to `Upgraded(address)` on the Identity Registry proxy and
  raise an operator alert on upgrade (architecture spec: "ERC-8004 registry indexing safety").
- **Surface agent counts via the API** `/stats`: registered agents and agents linked to x402
  activity, so the pipeline is observable end-to-end (the landing page can show it). The full
  agent profile page/endpoint is the next change.

## Capabilities

### New Capabilities
- `agent-identity`: ERC-8004 Identity Registry indexing (chain facts + agentWallet), the
  registration-file enrichment, the identity↔payments join view, UUPS upgrade safety, and the
  API surface for agent counts.

### Modified Capabilities
<!-- None. This change implements the architecture spec's existing invariants
     (ERC-8004 registry indexing safety, chain-agnostic (chain_id, registry_address,
     agent_id) keys, deterministic handlers, two schema domains) at the product
     level; it does not alter those requirements. -->

## Impact

- **Indexer** (`apps/indexer`): new Identity Registry contract in `ponder.config.ts` (address
  from `@observatory/shared` `ERC8004_MAINNET`; a new ABI under `abis/`); new chain-fact tables
  in `ponder.schema.ts` (agents, agent metadata, agent transfers); new deterministic handlers.
- **Schema/views**: new chain-fact tables for identities; a worker `views` addition
  (`v_agents`, current-`agentWallet` view, identity↔payments join); new `enrichment` table for
  registration files.
- **Worker** (`apps/worker`): new registration-file fetch job (agentURI → JSON) + migration(s);
  UUPS `Upgraded` alert path.
- **API** (`apps/api`): `/stats` extended with agent counts (additive, non-breaking).
- **Web** (`apps/web`): optional stats-strip cell for registered agents.
- **Chain constants**: Identity Registry address, event topic0s (`Registered`, `MetadataSet`,
  `URIUpdated`), and the `agentWallet` reserved key all trace to
  `docs/research/erc8004-anatomy.md`.
- **Out of scope (follow-ups):** Reputation Registry indexing/scoring and the Validation
  Registry (its Base proxy is an unactivated placeholder — gated off per the research); the
  agent profile page and its API; cross-chain identity indexing.
