import { MARKETS, MARKETS_RESOLVED_AT } from "@/config/markets.generated";
import { allowPublic, tooMany } from "@/lib/guard";
import { board } from "@/lib/server/board";
import { fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * GET /api/markets — the stock tokens Torrva quotes (each proven on chain: official stock token, Chainlink feed, Uniswap v3 USDG
 * pools) and, with ?board=1, a $1,000 quote on each token's best pool for that size at one block (cached 60 s).
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "markets", 30, 600))) return tooMany();
  const url = new URL(request.url);
  const list = { resolvedAtBlock: MARKETS_RESOLVED_AT, markets: MARKETS };
  if (url.searchParams.get("board") !== "1") return ok(list, 300);
  try {
    return ok({ ...list, board: await board() }, 30);
  } catch (e) {
    return fail(e);
  }
}
