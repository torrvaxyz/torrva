import { effectivePriceE18, gapBps, referenceE18, spotPriceE18 } from "@/lib/ticket/math";
import type { LegJson, QuoteResponse } from "@/lib/ticket/types";

/*
 * The owner's example, as a labelled SIMULATION (sample data, not a market): the share closed at $100, the token shows $98 on
 * screen, and a $1,000 swap returns 10 tokens, so the price paid is $100 per token: the 2% discount on screen is gone at that
 * size. Network fee is left out, as in the example. The two other ladder sizes are invented to show the shape of a ladder and
 * are labelled the same way. Every derived number is computed with the same arithmetic as a live ticket.
 */

const USD = "0x00000000000000000000000000000000000005d0";
const STOCK = "0x0000000000000000000000000000000000005700";
/** sqrtPriceX96 for 98 USD per token (token0 = 6-decimal dollar, token1 = 18-decimal token). */
const SQRT_98 = 8003252996398019988390276889636881n;
const SIZES = [1_000, 100, 10_000];
/** Tokens out per size (18 decimals): 10 for $1,000 as in the example; the others are illustrative. */
const OUT = [10n * 10n ** 18n, 1_015_228_426_395_939_086n, 95_238_095_238_095_238_095n];
/** Time shown for the sample close (labelled "sample" on the ticket). */
export const SIM_CLOSE_UNIX = 1_796_000_400;

export function simulationQuote(now = Math.floor(Date.now() / 1000)): QuoteResponse {
  const answer = 100n * 10n ** 8n;
  const ref = referenceE18(answer, 8);
  const legs: LegJson[] = SIZES.map((usd, i) => ({
    amountIn: String(BigInt(usd) * 10n ** 6n),
    amountInUsed: String(BigInt(usd) * 10n ** 6n),
    amountOut: String(OUT[i]),
    gasUsed: 0,
    sqrtPriceAfter: String(SQRT_98),
    ok: true,
  }));
  const eff = legs.map((l) => effectivePriceE18(BigInt(l.amountInUsed), 6, BigInt(l.amountOut), 18));
  const spot = spotPriceE18(SQRT_98, false, 6, 18);
  return {
    kind: "simulation",
    market: { id: "SAMPLE", label: "Sample stock token (simulation)", token: STOCK, decimals: 18, name: "Sample stock token" },
    sizesUsd: SIZES,
    pools: [
      {
        address: "0x0000000000000000000000000000000000005001",
        fee: 0,
        error: null,
        lens: {
          pool: { address: "0x0000000000000000000000000000000000005001", token0: USD, token1: STOCK, fee: 0, sqrtPriceX96: String(SQRT_98), tick: 0, liquidity: "0", decimals0: 6, decimals1: 18 },
          ref: { feed: "0x0000000000000000000000000000000000005f00", ok: true, roundId: "1", answer: String(answer), decimals: 8, updatedAt: Math.min(SIM_CLOSE_UNIX, now) },
          tokenIn: USD,
          tokenOut: STOCK,
          referenceE18: String(ref),
          spotPriceE18: String(spot),
          spotGapBps: String(gapBps(spot, ref)),
          legs,
          effectivePriceE18: eff.map(String),
          gapBps: eff.map((e) => String(gapBps(e, ref))),
          l2Block: 0,
          timestamp: now,
        },
      },
    ],
    feeds: {
      reference: { address: "0x0000000000000000000000000000000000005f00", description: "Sample close", mode: "24/5", roundId: "1", answer: String(answer), decimals: 8, updatedAt: Math.min(SIM_CLOSE_UNIX, now) },
      always: null,
      ethUsd: null,
      usdgUsd: null,
    },
    gas: { gasPriceWei: "0", l1Gas: 0, overheadGas: 0 },
    lens: { mode: "simulation", address: "" },
    block: null,
    readAt: now,
    timings: [],
  };
}
