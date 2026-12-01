import { e18ToNumber, effectivePriceE18, gapBps, referenceE18, spotPriceE18, unitsToNumber } from "@/lib/ticket/math";
import { sessionOf, type Session } from "@/lib/ticket/session";
import type { FeedRead, LensJson, PoolQuote, QuoteResponse } from "@/lib/ticket/types";

/*
 * Turns a /api/quote answer into the printed ticket: line items, the size ladder and the cross-check of the lens's numbers against
 * this file's own arithmetic (src/lib/ticket/math.ts, the bigint twin of TorrvaTicketMath.sol). Pure: the same function prints
 * live tickets, the order's labelled simulation and the unit tests.
 */

export type CrossCheck = { ok: boolean; checked: number; mismatches: string[] };

export type LadderRow = {
  sizeUsd: number;
  ok: boolean;
  partial: boolean;
  tokensOut: number;
  effectiveUsd: number;
  effectiveAfterFeeUsd: number;
  gapPct: number | null;
  networkFeeUsd: number | null;
  gasUsed: number;
};

export type Reference = {
  priceUsd: number;
  feed: string;
  description: string;
  mode: "24/5" | "24/7" | "crypto";
  roundId: string;
  updatedAt: number;
  ageSec: number;
  session: Session;
};

export type Ticket = {
  kind: "live" | "simulation";
  symbol: string;
  label: string;
  token: string;
  pool: { address: string; fee: number; feePct: string } | null;
  otherPools: { address: string; fee: number; tokensOut: number | null; note: string }[];
  sizeUsd: number;
  tokensOut: number;
  partial: boolean;
  networkFee: { usd: number | null; gasUnits: number; gasPriceGwei: number; ethUsd: number | null };
  effectiveUsd: number;
  effectiveAfterFeeUsd: number;
  reference: Reference | null;
  always: Reference | null;
  spotUsd: number | null;
  spotGapPct: number | null;
  gapPct: number | null;
  gapUsd: number | null;
  usdgUsd: number | null;
  ladder: LadderRow[];
  lens: QuoteResponse["lens"];
  block: number | null;
  l2Block: number | null;
  readAt: number;
  crossCheck: CrossCheck;
  error: string | null;
};

const feedPrice = (f: FeedRead) => (f ? Number(BigInt(f.answer)) / 10 ** f.decimals : null);

function toReference(f: FeedRead, now: number): Reference | null {
  if (!f) return null;
  const priceUsd = feedPrice(f);
  if (priceUsd === null || !(priceUsd > 0)) return null;
  return {
    priceUsd,
    feed: f.address,
    description: f.description,
    mode: f.mode,
    roundId: f.roundId,
    updatedAt: f.updatedAt,
    ageSec: Math.max(0, now - f.updatedAt),
    session: sessionOf(f.mode, f.updatedAt, now),
  };
}

/** Compares the lens's own effective prices, gaps and spot with this file's bigint arithmetic. */
export function crossCheck(lens: LensJson): CrossCheck {
  const mismatches: string[] = [];
  let checked = 0;
  const zeroForOne = lens.tokenIn.toLowerCase() === lens.pool.token0.toLowerCase();
  const [dIn, dOut] = zeroForOne ? [lens.pool.decimals0, lens.pool.decimals1] : [lens.pool.decimals1, lens.pool.decimals0];
  if (dIn > 18 || dOut > 18) return { ok: false, checked: 0, mismatches: ["token decimals above 18"] };
  const ref = lens.ref.ok ? referenceE18(BigInt(lens.ref.answer), lens.ref.decimals) : 0n;
  checked++;
  if (ref.toString() !== lens.referenceE18) mismatches.push(`reference ${lens.referenceE18} vs ${ref}`);
  const spot = spotPriceE18(BigInt(lens.pool.sqrtPriceX96), !zeroForOne, lens.pool.decimals0, lens.pool.decimals1);
  checked++;
  if (spot.toString() !== lens.spotPriceE18) mismatches.push(`spot ${lens.spotPriceE18} vs ${spot}`);
  checked++;
  if (gapBps(spot, ref).toString() !== lens.spotGapBps) mismatches.push(`spot gap ${lens.spotGapBps} vs ${gapBps(spot, ref)}`);
  lens.legs.forEach((leg, i) => {
    const eff = leg.ok && BigInt(leg.amountOut) > 0n ? effectivePriceE18(BigInt(leg.amountInUsed), dIn, BigInt(leg.amountOut), dOut) : 0n;
    checked++;
    if (eff.toString() !== lens.effectivePriceE18[i]) mismatches.push(`size ${i + 1} price ${lens.effectivePriceE18[i]} vs ${eff}`);
    const g = eff === 0n ? 0n : gapBps(eff, ref);
    checked++;
    if (g.toString() !== lens.gapBps[i]) mismatches.push(`size ${i + 1} gap ${lens.gapBps[i]} vs ${g}`);
  });
  return { ok: mismatches.length === 0, checked, mismatches };
}

/** Network fee of one leg in USD: (measured swap gas + router allowance + L1 data part) x gas price x ETH/USD. */
export function legFeeUsd(gasUsed: number, q: QuoteResponse): { usd: number | null; gasUnits: number; gasPriceGwei: number; ethUsd: number | null } {
  const gasUnits = gasUsed + q.gas.overheadGas + q.gas.l1Gas;
  const gasPriceGwei = Number(BigInt(q.gas.gasPriceWei)) / 1e9;
  const ethUsd = feedPrice(q.feeds.ethUsd);
  const usd = ethUsd === null ? null : ((gasUnits * Number(BigInt(q.gas.gasPriceWei))) / 1e18) * ethUsd;
  return { usd, gasUnits, gasPriceGwei, ethUsd };
}

function bestPool(pools: PoolQuote[], leg: number): PoolQuote | null {
  let best: PoolQuote | null = null;
  let bestOut = -1n;
  for (const p of pools) {
    const l = p.lens?.legs[leg];
    if (!l || !l.ok) continue;
    const out = BigInt(l.amountOut);
    if (out > bestOut) {
      bestOut = out;
      best = p;
    }
  }
  return best;
}

export function buildTicket(q: QuoteResponse, now = Math.floor(Date.now() / 1000)): Ticket {
  const reference = toReference(q.feeds.reference, now);
  if (reference && q.kind === "simulation") {
    reference.session = { state: "closed", label: "Last close (sample)", detail: "The order's example: the share closed at $100. Sample data, not a market price.", usRegular: false };
  }
  const always = toReference(q.feeds.always, now);
  const usdgUsd = feedPrice(q.feeds.usdgUsd);
  const best = bestPool(q.pools, 0);
  const base: Ticket = {
    kind: q.kind,
    symbol: q.market.id,
    label: q.market.label,
    token: q.market.token,
    pool: null,
    otherPools: [],
    sizeUsd: q.sizesUsd[0],
    tokensOut: 0,
    partial: false,
    networkFee: legFeeUsd(0, q),
    effectiveUsd: 0,
    effectiveAfterFeeUsd: 0,
    reference,
    always,
    spotUsd: null,
    spotGapPct: null,
    gapPct: null,
    gapUsd: null,
    usdgUsd,
    ladder: [],
    lens: q.lens,
    block: q.block,
    l2Block: null,
    readAt: q.readAt,
    crossCheck: { ok: false, checked: 0, mismatches: [] },
    error: null,
  };
  if (!best || !best.lens) {
    base.error = q.pools.length === 0 ? "No pool found on Robinhood Chain for this token." : "No Uniswap v3 pool on Robinhood Chain could fill this size.";
    return base;
  }
  const lens = best.lens;
  const zeroForOne = lens.tokenIn.toLowerCase() === lens.pool.token0.toLowerCase();
  const dOut = zeroForOne ? lens.pool.decimals1 : lens.pool.decimals0;
  const dIn = zeroForOne ? lens.pool.decimals0 : lens.pool.decimals1;
  const refUsd = reference?.priceUsd ?? null;
  const rows: LadderRow[] = lens.legs.map((leg, i) => {
    const tokensOut = unitsToNumber(BigInt(leg.amountOut), dOut);
    const paidUsd = unitsToNumber(BigInt(leg.amountInUsed), dIn);
    const fee = legFeeUsd(leg.gasUsed, q);
    const effectiveUsd = e18ToNumber(BigInt(lens.effectivePriceE18[i]));
    const afterFee = tokensOut > 0 ? (paidUsd + (fee.usd ?? 0)) / tokensOut : 0;
    return {
      sizeUsd: q.sizesUsd[i],
      ok: leg.ok && tokensOut > 0,
      partial: BigInt(leg.amountInUsed) < BigInt(leg.amountIn),
      tokensOut,
      effectiveUsd,
      effectiveAfterFeeUsd: afterFee,
      gapPct: refUsd && afterFee > 0 ? ((afterFee - refUsd) / refUsd) * 100 : null,
      networkFeeUsd: fee.usd,
      gasUsed: leg.gasUsed,
    };
  });
  const first = rows[0];
  const fee = legFeeUsd(lens.legs[0].gasUsed, q);
  const spotUsd = e18ToNumber(BigInt(lens.spotPriceE18));
  return {
    ...base,
    pool: { address: best.address, fee: best.fee, feePct: `${(best.fee / 10_000).toFixed(best.fee % 100 === 0 ? 2 : 3).replace(/0+$/, "").replace(/\.$/, "")}%` },
    otherPools: q.pools
      .filter((p) => p !== best)
      .map((p) => {
        const l = p.lens?.legs[0];
        const out = l && l.ok ? unitsToNumber(BigInt(l.amountOut), dOut) : null;
        return { address: p.address, fee: p.fee, tokensOut: out, note: p.error ?? (out === null ? "could not fill this size" : "fewer tokens for this size") };
      }),
    tokensOut: first.tokensOut,
    partial: first.partial,
    networkFee: fee,
    effectiveUsd: first.effectiveUsd,
    effectiveAfterFeeUsd: first.effectiveAfterFeeUsd,
    spotUsd: spotUsd > 0 ? spotUsd : null,
    spotGapPct: refUsd && spotUsd > 0 ? ((spotUsd - refUsd) / refUsd) * 100 : null,
    gapPct: first.gapPct,
    gapUsd: refUsd && first.tokensOut > 0 ? first.sizeUsd + (fee.usd ?? 0) - first.tokensOut * refUsd : null,
    ladder: rows,
    l2Block: lens.l2Block,
    crossCheck: crossCheck(lens),
  };
}
