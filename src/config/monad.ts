// src/config/monad.ts

// -------------------------
// Chain configuration
// -------------------------
export const monad = {
  id: 143,
  name: "Monad Mainnet",
  nativeCurrency: { name: "Monad", symbol: "MON", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.monad.xyz"] },
    public: { http: ["https://rpc.monad.xyz"] },
  },
  blockExplorers: {
    default: { name: "MonadScan", url: "https://monadscan.com" },
  },
};

// -------------------------
// App configuration
// -------------------------
export const EXPLORER_BASE = "https://monadscan.com";
export const CONTRACT_ADDRESS = "0x20780bF9eb35235cA33c62976CF6de5AA3395561";

// Token setup (new reality: initial supply = 2.1M, no max cap)
export const INITIAL_SUPPLY_TOKENS = 2_100_000;

// If you still want to show “circulating supply” as a manual config:
export const CIRCULATING_SUPPLY_TOKENS = 2_100_000;

// WMON token
export const WMON_ADDRESS = "0x3bd359c1119da7da1d913d1c4d2b7c461115433a";

// Uniswap V3 pools
export const V3_POOL_ADDRESS = "0xf6545a50c7673410f5d88e2417e98531a0ee9a73"; // bNote/WMON
export const WMON_USD_V3_POOL_ADDRESS = "0x63e48b725540a3db24acf6682a29f877808c53f2"; // WMON/USD (your new one)
