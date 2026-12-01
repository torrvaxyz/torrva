/*
 * Robinhood Chain (4663) contracts Torrva reads. Each address was read on chain on 30 Nov 2026 through the official RPC; the check
 * that confirmed it is on its line. None of them is a Torrva contract.
 */

/** Global Dollar (USDG), 6 decimals. Many lookalikes use the same symbol; only this address is used. */
export const USDG = "0x5fc5360d0400a0fd4f2af552add042d716f1d168";
/** Wrapped ether, 18 decimals. */
export const WETH = "0x0bd7d308f8e1639fab988df18a8011f41eacad73";

/** Uniswap v3 factory: getPool(NVDA, USDG, 500) answers the NVDA/USDG pool 0xd4eb…14a3 (same pool the public pool lists show). */
export const UNISWAP_V3_FACTORY = "0x1f7d7550b1b028f7571e69a784071f0205fd2efa";

/** Chainlink ETH / USD standard proxy, 8 decimals (description() "ETH / USD"). Prices the network fee. */
export const ETH_USD_FEED = "0x78f3556b67e17df817d51ef5a990cdaf09e8d3a9";
/** Chainlink USDG / USD, 8 decimals. Torrva counts 1 USDG as 1 USD and shows this feed next to every ticket. */
export const USDG_USD_FEED = "0x61b7e5650328764b076a108eff5fa7282a1b9ad2";

/** Arbitrum NodeInterface (virtual, eth_call only): gasEstimateL1Component(to, false, data) prices the L1 data part of a tx. */
export const NODE_INTERFACE = "0x00000000000000000000000000000000000000c8";

/**
 * Gas added to the pool swap's measured execution gas for the router call and the two token transfers a real swap makes. A fixed
 * allowance, stated on every ticket; the gas your wallet estimates for the actual swap is what you pay.
 */
export const ROUTER_OVERHEAD_GAS = 60_000;

/** Where the lens code is placed for one eth_call while TorrvaQuoteLens is not deployed (nothing lives there on chain). */
export const LENS_AT = "0x000000000000000000000000000000000000700a";

/** Default size ladder in USD (the order: $100 / $1k / $10k). */
export const LADDER_USD = [100, 1_000, 10_000] as const;
