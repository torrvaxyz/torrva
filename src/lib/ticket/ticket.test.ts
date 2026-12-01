import { test } from "node:test";
import assert from "node:assert/strict";
import { effectivePriceE18, gapBps, mulDiv, referenceE18, spotPriceE18 } from "@/lib/ticket/math";
import { in245Window, inUsRegular, sessionOf } from "@/lib/ticket/session";
import { simulationQuote } from "@/lib/ticket/simulation";
import { buildTicket, crossCheck, legFeeUsd } from "@/lib/ticket/ticket";
import { reasonsOf, REASONS } from "@/lib/ticket/reasons";
import { money, pct } from "@/lib/ticket/format";
import type { QuoteResponse } from "@/lib/ticket/types";
import { readFileSync } from "node:fs";

const E18 = 10n ** 18n;
const SQRT_98 = 8003252996398019988390276889636881n;

test("the order's example: $1,000 for 10 tokens is $100 each and the 2% screen discount is gone", () => {
  const t = buildTicket(simulationQuote(1_800_000_000), 1_800_000_000);
  assert.equal(t.kind, "simulation");
  assert.equal(t.tokensOut, 10);
  assert.equal(t.effectiveUsd, 100);
  assert.equal(t.effectiveAfterFeeUsd, 100);
  assert.equal(t.reference?.priceUsd, 100);
  assert.ok(Math.abs((t.spotUsd ?? 0) - 98) < 1e-6, `screen ${t.spotUsd}`);
  assert.ok(Math.abs((t.spotGapPct ?? 0) + 2) < 1e-4);
  assert.equal(t.gapPct, 0);
  assert.equal(t.gapUsd, 0);
  assert.equal(t.reference?.session.label, "Last close (sample)");
  assert.ok(t.crossCheck.ok, t.crossCheck.mismatches.join(","));
  assert.equal(pct(t.gapPct), "0.00%");
  assert.equal(money(t.effectiveAfterFeeUsd), "$100.00");
});

test("math mirrors the contract: effective price, reference, gap rounding toward zero, spot both ways", () => {
  assert.equal(effectivePriceE18(1_000n * 10n ** 6n, 6, 10n * E18, 18), 100n * E18);
  assert.equal(referenceE18(100n * 10n ** 8n, 8), 100n * E18);
  assert.equal(referenceE18(-1n, 8), 0n);
  assert.equal(gapBps(98n * E18, 100n * E18), -200n);
  assert.equal(gapBps(100n * E18 + 1n, 100n * E18), 0n);
  assert.equal(gapBps(99_999n, 100_000n), -0n);
  assert.equal(gapBps(5n, 0n), 0n);
  const spot = spotPriceE18(SQRT_98, false, 6, 18);
  assert.ok(spot > 98n * E18 - 10n ** 12n && spot < 98n * E18 + 10n ** 12n);
  const spot0 = spotPriceE18(784318793647005958862247n, true, 18, 6);
  assert.ok(spot0 > 98n * E18 - 10n ** 12n && spot0 < 98n * E18 + 10n ** 12n);
  assert.throws(() => mulDiv(1n, 1n, 0n));
  assert.throws(() => effectivePriceE18(1n, 19, 1n, 18));
});

test("cross-check catches a lens that disagrees by one unit", () => {
  const q = simulationQuote(1_800_000_000);
  const lens = q.pools[0].lens!;
  assert.ok(crossCheck(lens).ok);
  const bad = { ...lens, effectivePriceE18: [String(BigInt(lens.effectivePriceE18[0]) + 1n), ...lens.effectivePriceE18.slice(1)] };
  const r = crossCheck(bad);
  assert.equal(r.ok, false);
  assert.equal(r.mismatches.length, 1);
  assert.equal(crossCheck({ ...lens, spotGapBps: "0" }).ok, false);
});

test("network fee: (measured gas + router allowance + L1) x gas price x ETH/USD", () => {
  const q: QuoteResponse = {
    ...simulationQuote(1_800_000_000),
    gas: { gasPriceWei: String(20_000_000n), l1Gas: 50, overheadGas: 60_000 },
    feeds: { reference: null, always: null, usdgUsd: null, ethUsd: { address: "0x", description: "ETH / USD", mode: "crypto", roundId: "1", answer: String(3000n * 10n ** 8n), decimals: 8, updatedAt: 1 } },
  };
  const f = legFeeUsd(89_950, q);
  assert.equal(f.gasUnits, 150_000);
  assert.ok(Math.abs((f.usd ?? 0) - 150_000 * 0.02e-9 * 3000) < 1e-12);
});

test("a ticket with no pool says so instead of inventing a quote", () => {
  const q = { ...simulationQuote(1_800_000_000), pools: [] };
  const t = buildTicket(q, 1_800_000_000);
  assert.equal(t.error, "No pool found on Robinhood Chain for this token.");
  const failing = { ...simulationQuote(1_800_000_000), pools: [{ address: "0x1", fee: 500, lens: null, error: "the read failed" }] };
  assert.match(buildTicket(failing, 1_800_000_000).error ?? "", /could fill/);
});

test("the best pool is the one returning the most tokens; the others are listed", () => {
  const base = simulationQuote(1_800_000_000);
  const p = base.pools[0];
  const worse = { ...p, address: "0xworse", fee: 3000, lens: { ...p.lens!, legs: p.lens!.legs.map((l) => ({ ...l, amountOut: String(BigInt(l.amountOut) / 2n) })) } };
  const t = buildTicket({ ...base, pools: [worse, p] }, 1_800_000_000);
  assert.equal(t.pool?.address, p.address);
  assert.equal(t.otherPools.length, 1);
  assert.equal(t.otherPools[0].tokensOut, 5);
});

test("reference time: live round vs older round vs last close (24/5) and 24/7", () => {
  // Monday 30 Nov 2026 04:31 UTC = Sunday 23:31 New York: inside the 24/5 window, outside US regular hours.
  const mon = 1_796_013_086;
  assert.equal(in245Window(mon), true);
  assert.equal(inUsRegular(mon), false);
  assert.equal(sessionOf("24/5", mon - 600, mon).state, "live");
  assert.equal(sessionOf("24/5", mon - 7_200, mon).state, "stale");
  // Saturday 28 Nov 2026 15:00 UTC: weekend, the 24/5 feed is closed.
  const sat = Date.UTC(2026, 10, 28, 15, 0) / 1000;
  assert.equal(in245Window(sat), false);
  assert.equal(sessionOf("24/5", sat - 60_000, sat).label, "Last close");
  assert.equal(sessionOf("24/7", sat - 60, sat).state, "always");
  // Friday 19:59 New York (Sat 00:59 UTC) still open; 20:01 closed.
  assert.equal(in245Window(Date.UTC(2026, 10, 28, 0, 59) / 1000), true);
  assert.equal(in245Window(Date.UTC(2026, 10, 28, 1, 1) / 1000), false);
  // Tuesday 1 Dec 2026 15:00 UTC = 10:00 New York: regular hours.
  assert.equal(inUsRegular(Date.UTC(2026, 11, 1, 15, 0) / 1000), true);
});

test("reason bits match the contract's constants", () => {
  const sol = readFileSync(new URL("../../../contracts/src/TorrvaTicketLog.sol", import.meta.url), "utf8");
  for (const r of REASONS) {
    const m = sol.match(new RegExp(`${r.name} = (\\d+);`));
    assert.ok(m, r.name);
    assert.equal(BigInt(m![1]), r.bit, r.name);
  }
  assert.deepEqual(
    reasonsOf(1n | 32n).map((r) => r.name),
    ["R_NOT_FACTORY_POOL", "R_PARTIAL_FILL"],
  );
});
