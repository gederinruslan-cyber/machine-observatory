// ERC-8004 Identity Registry (ERC-721 "AgentIdentity") event surface — the events
// we index. Shapes and topic0s traced to docs/research/erc8004-anatomy.md.
//
// MetadataSet carries a `string indexed indexedMetadataKey` (arrives in the topic
// as a keccak hash) AND a plaintext `string metadataKey` copy in the data — we
// decode the key from data, never the hashed topic (the ERC-8004 gotcha).
export const AgentIdentityAbi = [
  {
    // topic0 0xca52e62c367d81bb2e328eb795f7c7ba24afb478408a26c0e201d155c449bc4a
    type: "event",
    name: "Registered",
    inputs: [
      { name: "agentId", type: "uint256", indexed: true },
      { name: "agentURI", type: "string", indexed: false },
      { name: "owner", type: "address", indexed: true },
    ],
  },
  {
    // topic0 0x2c149ed548c6d2993cd73efe187df6eccabe4538091b33adbd25fafdb8a1468b
    type: "event",
    name: "MetadataSet",
    inputs: [
      { name: "agentId", type: "uint256", indexed: true },
      { name: "indexedMetadataKey", type: "string", indexed: true },
      { name: "metadataKey", type: "string", indexed: false },
      { name: "metadataValue", type: "bytes", indexed: false },
    ],
  },
  {
    // topic0 0x3a2c7fffc2cba7582c690e3b82c453ea02a308326a98a3ad7576c606336409fb
    type: "event",
    name: "URIUpdated",
    inputs: [
      { name: "agentId", type: "uint256", indexed: true },
      { name: "newURI", type: "string", indexed: false },
      { name: "updatedBy", type: "address", indexed: true },
    ],
  },
  {
    // ERC-721 ownership. An NFT transfer clears the agent's agentWallet.
    type: "event",
    name: "Transfer",
    inputs: [
      { name: "from", type: "address", indexed: true },
      { name: "to", type: "address", indexed: true },
      { name: "tokenId", type: "uint256", indexed: true },
    ],
  },
  {
    // UUPS proxy upgrade — subscribe and alert (registry ABI may change).
    type: "event",
    name: "Upgraded",
    inputs: [{ name: "implementation", type: "address", indexed: true }],
  },
] as const;
