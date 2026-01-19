// src/config/abi.ts

export const bankNoteAbi = [
  // ERC20
  { type: "function", name: "name", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", name: "symbol", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", name: "totalSupply", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "a", type: "address" }], outputs: [{ type: "uint256" }] },

  // staking state
  { type: "function", name: "shareRate", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "totalShares", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "metrics", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }, { type: "uint256" }] },

  // stakes
  {
    type: "function",
    name: "stakesOf",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [
      {
        type: "tuple[]",
        components: [
          { name: "startTimestamp", type: "uint40" },
          { name: "lockDays", type: "uint16" },
          { name: "amount", type: "uint256" },
          { name: "shares", type: "uint256" },
          { name: "autoRenew", type: "bool" },
        ],
      },
    ],
  },

  // helpers
  { type: "function", name: "daysUntilUnlocked", stateMutability: "view", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "int256" }] },
  { type: "function", name: "pendingRewards", stateMutability: "view", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "uint256" }] },

  // actions
  {
    type: "function",
    name: "stakeStart",
    stateMutability: "nonpayable",
    inputs: [
      { name: "amount", type: "uint256" },
      { name: "daysLocked", type: "uint16" },
      { name: "autoRenew", type: "bool" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "stakeEnd",
    stateMutability: "nonpayable",
    inputs: [{ name: "idx", type: "uint256" }],
    outputs: [],
  },

  // (optional if you already added these constants before)
  { type: "function", name: "BASIS", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "APR_BASIS", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "EARLY_PENALTY_BASIS", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "LATE_PENALTY_BASIS", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "LPB_PER_YEAR_BPS", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "LPB_MAX_YEARS", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "BPB_MAX_BPS", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "BPB_CAP", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
] as const;

// Minimal Uniswap V3 pool ABI for pricing
export const uniV3PoolAbi = [
  { type: "function", name: "token0", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "token1", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  {
    type: "function",
    name: "slot0",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "sqrtPriceX96", type: "uint160" },
      { name: "tick", type: "int24" },
      { name: "observationIndex", type: "uint16" },
      { name: "observationCardinality", type: "uint16" },
      { name: "observationCardinalityNext", type: "uint16" },
      { name: "feeProtocol", type: "uint8" },
      { name: "unlocked", type: "bool" },
    ],
  },
] as const;
