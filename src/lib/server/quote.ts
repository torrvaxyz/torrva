import "server-only";
import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { CONTRACTS, lensLive } from "@/config/contracts";
import { ETH_USD_FEED, LADDER_USD, LENS_AT, NODE_INTERFACE, ROUTER_OVERHEAD_GAS, USDG, USDG_USD_FEED } from "@/config/dex";
import { MARKETS, type Market } from "@/config/markets.generated";
import { FEED_ABI, LENS_ABI, LENS_RUNTIME, NODE_INTERFACE_ABI } from "@/lib/abi";
import { rpc, rpcBatchAnswers } from "@/lib/feeds/rpc";
import type { FeedRead, LensJson, PoolQuote, QuoteResponse } from "@/lib/ticket/types";

/*
 * One quote ticket, read at ONE block: the reference feed(s), ETH/USD and USDG/USD, the gas price, the L1 data part of a swap-sized
 * transaction (Arbitrum NodeInterface), and TorrvaQuoteLens.quoteLadder for every Uniswap v3 stock/USDG pool of the token. While the
 * lens is not deployed its compiled runtime code is placed at LENS_AT for the eth_call (state override); nothing is sent.
 */

export const MIN_USD = 1;
export const MAX_USD = 1_000_000;
/** Bytes of a typical exactInputSingle router call: the size the L1 data part is priced for. */
const SWAP_CALLDATA_BYTES = 356;

export function findMarket(id: string): Market | null {
  const k = id.trim().toUpperCase();
  return MARKETS.find((m) => m.id === k) ?? null;
}

/** The visitor's size first, then the ladder sizes that differ from it. */
export function sizesFor(usd: number): number[] {
  return [usd, ...LADDER_USD.filter((s) => s !== usd)];
}

const call = (to: string, data: Hex, block: Hex, override?: Record<string, { code: Hex }>) => ({
  method: "eth_call",
  params: override ? [{ to, data }, block, override] : [{ to, data }, block],
});

function feedCalls(addr: string, block: Hex) {
  return [
    call(addr, encodeFunctionData({ abi: FEED_ABI, functionName: "latestRoundData" }), block),
    call(addr, encodeFunctionData({ abi: FEED_ABI, functionName: "decimals" }), block),
    call(addr, encodeFunctionData({ abi: FEED_ABI, functionName: "description" }), block),
  ];
}

function decodeFeed(addr: string, mode: "24/5" | "24/7" | "crypto", a: unknown[]): FeedRead {
  try {
    const [round, dec, desc] = a as Hex[];
    if (!round || !dec || !desc) return null;
    const r = decodeFunctionResult({ abi: FEED_ABI, functionName: "latestRoundData", data: round }) as readonly [bigint, bigint, bigint, bigint, bigint];
    const d = decodeFunctionResult({ abi: FEED_ABI, functionName: "decimals", data: dec }) as number;
    const s = decodeFunctionResult({ abi: FEED_ABI, functionName: "description", data: desc }) as string;
    if (r[1] <= 0n || r[3] === 0n) return null;
    return { address: addr, description: s, mode, roundId: r[0].toString(), answer: r[1].toString(), decimals: Number(d), updatedAt: Number(r[3]) };
  } catch {
    return null;
  }
}

type RawLadder = {
  pool: { pool: string; token0: string; token1: string; fee: number; sqrtPriceX96: bigint; tick: number; liquidity: bigint; decimals0: number; decimals1: number };
  ref: { feed: string; ok: boolean; roundId: bigint; answer: bigint; decimals: number; updatedAt: bigint };
  tokenIn: string;
  tokenOut: string;
  referenceE18: bigint;
  spotPriceE18: bigint;
  spotGapBps: bigint;
  legs: readonly { amountIn: bigint; amountInUsed: bigint; amountOut: bigint; gasUsed: bigint; sqrtPriceAfter: bigint; ok: boolean }[];
  effectivePriceE18: readonly bigint[];
  gapBps: readonly bigint[];
  l2Block: bigint;
  timestamp: bigint;
};

export function lensToJson(q: RawLadder): LensJson {
  return {
    pool: {
      address: q.pool.pool.toLowerCase(),
      token0: q.pool.token0.toLowerCase(),
      token1: q.pool.token1.toLowerCase(),
      fee: Number(q.pool.fee),
      sqrtPriceX96: q.pool.sqrtPriceX96.toString(),
      tick: Number(q.pool.tick),
      liquidity: q.pool.liquidity.toString(),
      decimals0: Number(q.pool.decimals0),
      decimals1: Number(q.pool.decimals1),
    },
    ref: { feed: q.ref.feed.toLowerCase(), ok: q.ref.ok, roundId: q.ref.roundId.toString(), answer: q.ref.answer.toString(), decimals: Number(q.ref.decimals), updatedAt: Number(q.ref.updatedAt) },
    tokenIn: q.tokenIn.toLowerCase(),
    tokenOut: q.tokenOut.toLowerCase(),
    referenceE18: q.referenceE18.toString(),
    spotPriceE18: q.spotPriceE18.toString(),
    spotGapBps: q.spotGapBps.toString(),
    legs: q.legs.map((l) => ({ amountIn: l.amountIn.toString(), amountInUsed: l.amountInUsed.toString(), amountOut: l.amountOut.toString(), gasUsed: Number(l.gasUsed), sqrtPriceAfter: l.sqrtPriceAfter.toString(), ok: l.ok })),
    effectivePriceE18: q.effectivePriceE18.map(String),
    gapBps: q.gapBps.map(String),
    l2Block: Number(q.l2Block),
    timestamp: Number(q.timestamp),
  };
}

/** Where the lens runs for this read: the deployed contract, or its code placed at LENS_AT for one eth_call. */
export function lensTarget(): { to: string; override?: Record<string, { code: Hex }>; mode: "deployed" | "override" } {
  if (lensLive()) return { to: CONTRACTS.lens, mode: "deployed" };
  return { to: LENS_AT, override: { [LENS_AT]: { code: LENS_RUNTIME } }, mode: "override" };
}

export async function readQuote(market: Market, usd: number): Promise<QuoteResponse> {
  const timings: { step: string; ms: number }[] = [];
  let t = Date.now();
  const lap = (step: string) => {
    const n = Date.now();
    timings.push({ step, ms: n - t });
    t = n;
  };
  const blockHex = await rpc<Hex>("eth_blockNumber", []);
  lap("block");
  const sizes = sizesFor(usd);
  const amounts = sizes.map((s) => BigInt(Math.round(s * 1e6)));
  const ref = market.feeds.find((f) => f.mode === "24/5") ?? market.feeds[0];
  const always = market.feeds.find((f) => f.mode === "24/7" && f.address !== ref.address) ?? null;
  const target = lensTarget();
  const feedsBatch = [
    ...feedCalls(ref.address, blockHex),
    ...(always ? feedCalls(always.address, blockHex) : []),
    ...feedCalls(ETH_USD_FEED, blockHex),
    ...feedCalls(USDG_USD_FEED, blockHex),
    { method: "eth_gasPrice", params: [] },
    call(NODE_INTERFACE, encodeFunctionData({ abi: NODE_INTERFACE_ABI, functionName: "gasEstimateL1Component", args: [USDG, false, `0x${"ab".repeat(SWAP_CALLDATA_BYTES)}`] }), blockHex),
  ];
  const lensBatch = market.pools.map((p) => call(target.to, encodeFunctionData({ abi: LENS_ABI, functionName: "quoteLadder", args: [p.address, USDG, amounts, ref.address] }), blockHex, target.override));
  const [fa, la] = await Promise.all([rpcBatchAnswers(feedsBatch), rpcBatchAnswers(lensBatch)]);
  lap("feeds, gas and pools");
  const val = (i: number) => (fa[i]?.kind === "ok" ? (fa[i] as { result: unknown }).result : null);
  let k = 0;
  const take = () => [val(k++), val(k++), val(k++)];
  const reference = decodeFeed(ref.address, ref.mode, take());
  const alwaysRead = always ? decodeFeed(always.address, "24/7", take()) : null;
  const ethUsd = decodeFeed(ETH_USD_FEED, "crypto", take());
  const usdgUsd = decodeFeed(USDG_USD_FEED, "crypto", take());
  const gasPrice = val(k++) as Hex | null;
  const l1Raw = val(k++) as Hex | null;
  let l1Gas = 0;
  try {
    if (l1Raw) l1Gas = Number((decodeFunctionResult({ abi: NODE_INTERFACE_ABI, functionName: "gasEstimateL1Component", data: l1Raw }) as readonly [bigint, bigint, bigint])[0]);
  } catch {
    l1Gas = 0;
  }
  const pools: PoolQuote[] = market.pools.map((p, i) => {
    const a = la[i];
    if (!a || a.kind !== "ok") return { address: p.address, fee: p.fee, lens: null, error: a?.kind === "revert" ? "the lens refused this pool" : "the read failed" };
    try {
      const q = decodeFunctionResult({ abi: LENS_ABI, functionName: "quoteLadder", data: a.result as Hex }) as RawLadder;
      return { address: p.address, fee: p.fee, lens: lensToJson(q), error: null };
    } catch {
      return { address: p.address, fee: p.fee, lens: null, error: "unreadable answer" };
    }
  });
  lap("decode");
  return {
    kind: "live",
    market: { id: market.id, label: market.label, token: market.token, decimals: market.decimals, name: market.name },
    sizesUsd: sizes,
    pools,
    feeds: { reference, always: alwaysRead, ethUsd, usdgUsd },
    gas: { gasPriceWei: gasPrice ? BigInt(gasPrice).toString() : "0", l1Gas, overheadGas: ROUTER_OVERHEAD_GAS },
    lens: { mode: target.mode, address: target.to },
    block: Number(BigInt(blockHex)),
    readAt: Math.floor(Date.now() / 1000),
    timings,
  };
}
