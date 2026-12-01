import { NextResponse } from "next/server";
import { allowPublic, tooMany } from "@/lib/guard";
import { memo } from "@/lib/server/chainread";
import { findMarket, MAX_USD, MIN_USD, readQuote } from "@/lib/server/quote";
import { bad, fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * GET /api/quote?t=NVDA&usd=1000 — one quote ticket's raw reads at one block (feeds, gas, every Uniswap v3 USDG pool of the token
 * through TorrvaQuoteLens). The page prints the ticket and cross-checks the lens's arithmetic in the browser. 20 per minute per
 * network; the same ticket is shared for 12 s.
 */
const cached = memo(12_000, async (key: string) => {
  const [id, usd] = key.split(":");
  const m = findMarket(id);
  if (!m) throw new Error("unknown market");
  return readQuote(m, Number(usd));
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const t = (url.searchParams.get("t") ?? "").slice(0, 12);
  const usdRaw = url.searchParams.get("usd") ?? "1000";
  if (!/^[A-Za-z]{1,8}$/.test(t)) return bad("t must be a stock-token symbol from /api/markets.");
  const m = findMarket(t);
  if (!m) return NextResponse.json({ error: "No pool found on Robinhood Chain for this token in Torrva's list.", listed: "/api/markets" }, { status: 404 });
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(usdRaw)) return bad(`usd must be a number from ${MIN_USD} to ${MAX_USD.toLocaleString("en-US")}.`);
  const usd = Number(usdRaw);
  if (!(usd >= MIN_USD && usd <= MAX_USD)) return bad(`usd must be from ${MIN_USD} to ${MAX_USD.toLocaleString("en-US")}.`);
  if (!(await allowPublic(getStore(), request, "quote", 20, 600))) return tooMany();
  try {
    return ok(await cached(`${m.id}:${usd}`), 10);
  } catch (e) {
    return fail(e);
  }
}
