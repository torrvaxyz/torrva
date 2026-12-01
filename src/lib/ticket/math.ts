/*
 * Bigint mirror of contracts/src/TorrvaTicketMath.sol. The site recomputes every lens answer with these functions and shows
 * "math matches the lens" only when each value is equal to the last unit. Every division rounds toward zero, as in Solidity.
 */

export const E18 = 10n ** 18n;
const Q128 = 1n << 128n;

export function mulDiv(a: bigint, b: bigint, d: bigint): bigint {
  if (d === 0n) throw new Error("division by zero");
  const r = (a * b) / d;
  if (r >= 1n << 256n) throw new Error("overflow");
  return r;
}

/** Input-token units per one whole output token, scaled 1e18. */
export function effectivePriceE18(amountIn: bigint, decIn: number, amountOut: bigint, decOut: number): bigint {
  if (decIn > 18 || decOut > 18) throw new Error("bad decimals");
  if (amountOut === 0n) return 0n;
  return mulDiv(amountIn, 10n ** BigInt(decOut + 18), amountOut * 10n ** BigInt(decIn));
}

export function referenceE18(answer: bigint, decimals: number): bigint {
  if (decimals > 18) throw new Error("bad decimals");
  if (answer <= 0n) return 0n;
  return answer * 10n ** BigInt(18 - decimals);
}

/** (price - reference) / reference in basis points, signed; rounds toward zero. 0 when there is no reference. */
export function gapBps(price: bigint, reference: bigint): bigint {
  if (reference === 0n) return 0n;
  if (price >= reference) return mulDiv(price - reference, 10_000n, reference);
  return -mulDiv(reference - price, 10_000n, reference);
}

/** Mid price of the output token in input units (1e18) from sqrtPriceX96. */
export function spotPriceE18(sqrtPriceX96: bigint, outIsToken0: boolean, dec0: number, dec1: number): bigint {
  if (dec0 > 18 || dec1 > 18) throw new Error("bad decimals");
  if (sqrtPriceX96 === 0n) return 0n;
  const ratioX128 = mulDiv(sqrtPriceX96, sqrtPriceX96, 1n << 64n);
  if (ratioX128 === 0n) return 0n;
  if (outIsToken0) return mulDiv(ratioX128, 10n ** BigInt(dec0 + 18), Q128) / 10n ** BigInt(dec1);
  return mulDiv(Q128, 10n ** BigInt(dec1 + 18), ratioX128) / 10n ** BigInt(dec0);
}

/** A 1e18-scaled value as a JS number (display only). */
export const e18ToNumber = (v: bigint) => Number(v / 10n ** 6n) / 1e12;

/** Raw token units to a JS number of whole tokens (display only). */
export const unitsToNumber = (v: bigint, decimals: number) => Number(v) / 10 ** decimals;
