import "server-only";
import { decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { CONTRACTS, logLive } from "@/config/contracts";
import { USDG } from "@/config/dex";
import type { Market } from "@/config/markets.generated";
import { LOG_ABI } from "@/lib/abi";
import artifacts from "@/lib/contracts/artifacts.json";
import { rpcBatchAnswers } from "@/lib/feeds/rpc";
import { reasonsOf } from "@/lib/ticket/reasons";

/*
 * Dry run of stamp() without a wallet: the exact call data a wallet would send, and what TorrvaTicketLog says about it right now
 * (checkStamp reason bits from eth_call), and stamp() itself run as an eth_call from a placeholder sender (its return value is
 * the ticket number it would get). The values it would store are the lens quote of the same block, printed on the ticket (same
 * code path). While the log is not deployed, its runtime code runs at a throwaway address (state override).
 */

export const DRY_FROM = "0x0000000000000000000000000000000000000001";
const LOG_AT = "0x000000000000000000000000000000000000709a";

export type DryRun = {
  to: string;
  deployed: boolean;
  from: string;
  function: string;
  args: { pool: string; tokenIn: string; amountIn: string; feed: string; ticketHash: string };
  calldata: string;
  reasons: string;
  reasonTexts: string[];
  stampReturns: string | null;
  block: string;
};

export async function dryRun(market: Market, usd: number, ticketHash: Hex, block: Hex, poolChoice?: string): Promise<DryRun> {
  const pool = market.pools.find((p) => p.address === poolChoice?.toLowerCase())?.address ?? market.pools[0].address;
  const feed = (market.feeds.find((f) => f.mode === "24/5") ?? market.feeds[0]).address;
  const amountIn = BigInt(Math.round(usd * 1e6));
  const to = logLive() ? CONTRACTS.log : LOG_AT;
  const override = logLive() ? undefined : { [LOG_AT]: { code: artifacts.contracts.TorrvaTicketLog.runtime as Hex } };
  const args = [pool, USDG, amountIn, feed] as const;
  const check = encodeFunctionData({ abi: LOG_ABI, functionName: "checkStamp", args });
  const calldata = encodeFunctionData({ abi: LOG_ABI, functionName: "stamp", args: [...args, ticketHash] });
  const p = (data: Hex) => (override ? [{ from: DRY_FROM, to, data }, block, override] : [{ from: DRY_FROM, to, data }, block]);
  const [c, s] = await rpcBatchAnswers([
    { method: "eth_call", params: p(check) },
    { method: "eth_call", params: p(calldata) },
  ]);
  let reasons = "unknown";
  if (c?.kind === "ok") reasons = (decodeFunctionResult({ abi: LOG_ABI, functionName: "checkStamp", data: c.result as Hex }) as bigint).toString();
  let stampReturns: string | null = null;
  if (s?.kind === "ok") stampReturns = (decodeFunctionResult({ abi: LOG_ABI, functionName: "stamp", data: s.result as Hex }) as bigint).toString();
  return {
    to,
    deployed: logLive(),
    from: DRY_FROM,
    function: "stamp(address pool, address tokenIn, uint256 amountIn, address feed, bytes32 ticketHash)",
    args: { pool, tokenIn: USDG, amountIn: amountIn.toString(), feed, ticketHash },
    calldata,
    reasons,
    reasonTexts: reasons === "unknown" ? ["The chain could not be read."] : reasonsOf(BigInt(reasons)).map((r) => r.text),
    stampReturns,
    block: BigInt(block).toString(),
  };
}
