/* JSON shapes passed from /api/quote to the page. Big numbers travel as decimal strings. */

export type PoolJson = {
  address: string;
  token0: string;
  token1: string;
  fee: number;
  sqrtPriceX96: string;
  tick: number;
  liquidity: string;
  decimals0: number;
  decimals1: number;
};

export type RefJson = { feed: string; ok: boolean; roundId: string; answer: string; decimals: number; updatedAt: number };

export type LegJson = {
  amountIn: string;
  amountInUsed: string;
  amountOut: string;
  gasUsed: number;
  sqrtPriceAfter: string;
  ok: boolean;
};

/** One TorrvaQuoteLens.quoteLadder answer, as returned on chain. */
export type LensJson = {
  pool: PoolJson;
  ref: RefJson;
  tokenIn: string;
  tokenOut: string;
  referenceE18: string;
  spotPriceE18: string;
  spotGapBps: string;
  legs: LegJson[];
  effectivePriceE18: string[];
  gapBps: string[];
  l2Block: number;
  timestamp: number;
};

export type FeedRead = {
  address: string;
  description: string;
  mode: "24/5" | "24/7" | "crypto";
  roundId: string;
  answer: string;
  decimals: number;
  updatedAt: number;
} | null;

export type PoolQuote = { address: string; fee: number; lens: LensJson | null; error: string | null };

export type QuoteResponse = {
  kind: "live" | "simulation";
  market: { id: string; label: string; token: string; decimals: number; name: string };
  /** Sizes quoted, in USD, in the order of every lens leg: the visitor's size first, then the ladder. */
  sizesUsd: number[];
  pools: PoolQuote[];
  feeds: { reference: FeedRead; always: FeedRead; ethUsd: FeedRead; usdgUsd: FeedRead };
  gas: { gasPriceWei: string; l1Gas: number; overheadGas: number };
  lens: { mode: "deployed" | "override" | "simulation"; address: string };
  block: number | null;
  readAt: number;
  timings: { step: string; ms: number }[];
};
