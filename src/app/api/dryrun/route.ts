import type { Hex } from "viem";
import { allowPublic, tooMany } from "@/lib/guard";
import { rpc } from "@/lib/feeds/rpc";
import { dryRun } from "@/lib/server/dryrun";
import { findMarket, MAX_USD, MIN_USD } from "@/lib/server/quote";
import { bad, fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/* GET /api/dryrun?t=NVDA&usd=1000&hash=0x… — what stamp() would send and what the ticket log answers now. Nothing is sent. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const m = findMarket((url.searchParams.get("t") ?? "").slice(0, 12));
  if (!m) return bad("Unknown market.");
  const usdRaw = url.searchParams.get("usd") ?? "";
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(usdRaw)) return bad("usd must be a number.");
  const usd = Number(usdRaw);
  if (!(usd >= MIN_USD && usd <= MAX_USD)) return bad("usd out of range.");
  const hash = url.searchParams.get("hash") ?? `0x${"0".repeat(64)}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) return bad("hash must be 32 bytes of hex.");
  if (!(await allowPublic(getStore(), request, "dryrun", 10, 300))) return tooMany();
  try {
    const block = await rpc<Hex>("eth_blockNumber", []);
    return ok(await dryRun(m, usd, hash as Hex, block, url.searchParams.get("pool") ?? undefined), 5);
  } catch (e) {
    return fail(e);
  }
}
