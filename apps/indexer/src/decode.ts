// Settlement calldata decoding (quality spec: "Calldata decoding is a pure,
// fixture-tested unit"). The implementation lives in @observatory/shared so the
// worker's historical backfill decodes archived settlements through the exact
// same path as live indexing — no `ponder:*` imports, loads under vitest. This
// module stays the indexer's stable decode entry point (handler + fixture tests
// import from here).
export {
  decodeSettlementCalldata,
  USDC_BASE_LOWER,
  type DecodedSettlement,
} from "@observatory/shared";
