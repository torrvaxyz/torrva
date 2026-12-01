import "server-only";
import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { USDG } from "@/config/dex";
import { MARKETS } from "@/config/markets.generated";
import { LENS_ABI } from "@/lib/abi";
import { rpc, rpcBatchAnswers } from "@/lib/feeds/rpc";
import { lensTarget, lensToJson } from "@/lib/server/quote";
import type { LensJson } from "@/lib/ticket/types";

/*
 * The markets board: for every resolved stock token, a lens call on each of its Uniswap v3 USDG pools at the same block for a $1,000
 * buy, with the 24/5 reference feed; the row shows the pool that returns the most tokens (as a ticket does). Gives the screen (mid)
 * price, the $1,000 price and both gaps. Cached 60 s.
 */

export type BoardRow = { id: string; label: string; token: string; pool: string; fee: number; feed: string; feedMode: string; lens: LensJson | null; error: string | null };
export type Board = { block: number | null; rows: BoardRow[]; sizeUsd: number; lensMode: string; readAt: number };

let cache: { at: number; value: Board } | null = null;
let flying: Promise<Board> | null = null;

export async function board(): Promise<Board> {
  if (cache && Date.now() - cache.at < 60_000) return cache.value;
  flying ??= build()
    .then((v) => {
      if (v.rows.some((r) => r.lens) || !cache) cache = { at: Date.now(), value: v };
      return cache.value;
    })
    .finally(() => {
      flying = null;
    });
  return flying;
}

async function build(): Promise<Board> {
  const blockHex = await rpc<Hex>("eth_blockNumber", []);
  const target = lensTarget();
  const size = 1_000;
  const jobs = MARKETS.flatMap((m, mi) => {
    const feed = (m.feeds.find((f) => f.mode === "24/5") ?? m.feeds[0]).address;
    return m.pools.map((p) => {
      const data = encodeFunctionData({ abi: LENS_ABI, functionName: "quoteLadder", args: [p.address, USDG, [BigInt(size * 1e6)], feed] });
      return { mi, pool: p, call: { method: "eth_call", params: target.override ? [{ to: target.to, data }, blockHex, target.override] : [{ to: target.to, data }, blockHex] } };
    });
  });
  const answers: Awaited<ReturnType<typeof rpcBatchAnswers>> = [];
  for (let i = 0; i < jobs.length; i += 8) answers.push(...(await rpcBatchAnswers(jobs.slice(i, i + 8).map((j) => j.call))));
  const rows: BoardRow[] = MARKETS.map((m, mi) => {
    const f = m.feeds.find((x) => x.mode === "24/5") ?? m.feeds[0];
    let best: { pool: (typeof m.pools)[number]; lens: LensJson } | null = null;
    let err: string | null = null;
    jobs.forEach((j, k) => {
      if (j.mi !== mi) return;
      const a = answers[k];
      if (!a || a.kind !== "ok") {
        err ??= a?.kind === "revert" ? "the lens refused this pool" : "the read failed";
        return;
      }
      try {
        const lens = lensToJson(decodeFunctionResult({ abi: LENS_ABI, functionName: "quoteLadder", data: a.result as Hex }) as never);
        if (!lens.legs[0]?.ok) return;
        if (!best || BigInt(lens.legs[0].amountOut) > BigInt(best.lens.legs[0].amountOut)) best = { pool: j.pool, lens };
      } catch {
        err ??= "unreadable answer";
      }
    });
    const chosen = best as { pool: (typeof m.pools)[number]; lens: LensJson } | null;
    const pool = chosen?.pool ?? m.pools[0];
    return { id: m.id, label: m.label, token: m.token, pool: pool.address, fee: pool.fee, feed: f.address, feedMode: f.mode, lens: chosen?.lens ?? null, error: chosen ? null : (err ?? "no pool filled $1,000") };
  });
  return { block: Number(BigInt(blockHex)), rows, sizeUsd: size, lensMode: target.mode, readAt: Math.floor(Date.now() / 1000) };
}
