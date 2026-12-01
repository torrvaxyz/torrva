import "server-only";
import { decodeEventLog } from "viem";
import { CONTRACTS, logLive } from "@/config/contracts";
import { LOG_ABI } from "@/lib/abi";
import { scanBack } from "@/lib/logscan";
import { headBlock, logReader, type RawLog } from "@/lib/server/chainread";

/*
 * The public ticket log: every TorrvaTicketLog event since deployment (whole history, newest first, unread ranges reported),
 * folded into tickets with their reference round and the swap attached later. Cached 15 s, one scan at a time.
 */

export type LoggedTicket = {
  id: number;
  author: string;
  tokenOut: string;
  tokenIn: string;
  pool: string;
  amountIn: string;
  quotedOut: string;
  effectivePriceE18: string;
  gapBps: string;
  ticketHash: string;
  feed: string | null;
  roundId: string | null;
  refAnswer: string | null;
  refDecimals: number | null;
  refUpdatedAt: number | null;
  l2Block: number | null;
  tx: string;
  block: number;
  swap: { tx: string; receivedOut: string; receivedVsQuotedBps: string; attachTx: string } | null;
};

export type LogView = {
  deployed: boolean;
  address: string;
  tickets: LoggedTicket[];
  counts: { TicketStamped: number; TicketReference: number; SwapAttached: number };
  scanned: { from: number; to: number; gaps: [number, number][]; stopped: boolean } | null;
  readAt: number;
};

let cache: { at: number; value: LogView } | null = null;
let flying: Promise<LogView> | null = null;

export async function logView(): Promise<LogView> {
  if (cache && Date.now() - cache.at < 15_000) return cache.value;
  flying ??= build()
    .then((v) => {
      cache = { at: Date.now(), value: v };
      return v;
    })
    .finally(() => {
      flying = null;
    });
  return flying;
}

type Decoded = { eventName: string; args: Record<string, unknown> };

export function foldLogs(logs: RawLog[]): Pick<LogView, "tickets" | "counts"> {
  const counts = { TicketStamped: 0, TicketReference: 0, SwapAttached: 0 };
  const byId = new Map<number, LoggedTicket>();
  const sorted = [...logs].sort((a, b) => Number(BigInt(a.blockNumber) - BigInt(b.blockNumber)) || Number(BigInt(a.logIndex) - BigInt(b.logIndex)));
  for (const l of sorted) {
    let d: Decoded;
    try {
      d = decodeEventLog({ abi: LOG_ABI, data: l.data as `0x${string}`, topics: l.topics as [`0x${string}`] }) as unknown as Decoded;
    } catch {
      continue;
    }
    const a = d.args;
    const id = Number(a.id as bigint);
    if (d.eventName === "TicketStamped") {
      counts.TicketStamped++;
      byId.set(id, {
        id,
        author: String(a.author).toLowerCase(),
        tokenOut: String(a.tokenOut).toLowerCase(),
        tokenIn: String(a.tokenIn).toLowerCase(),
        pool: String(a.pool).toLowerCase(),
        amountIn: String(a.amountIn),
        quotedOut: String(a.quotedOut),
        effectivePriceE18: String(a.effectivePriceE18),
        gapBps: String(a.gapBps),
        ticketHash: String(a.ticketHash),
        feed: null,
        roundId: null,
        refAnswer: null,
        refDecimals: null,
        refUpdatedAt: null,
        l2Block: null,
        tx: l.transactionHash,
        block: Number(BigInt(l.blockNumber)),
        swap: null,
      });
    } else if (d.eventName === "TicketReference") {
      counts.TicketReference++;
      const t = byId.get(id);
      if (t) {
        t.feed = String(a.feed).toLowerCase();
        t.roundId = String(a.roundId);
        t.refAnswer = String(a.answer);
        t.refDecimals = Number(a.decimals);
        t.refUpdatedAt = Number(a.updatedAt);
        t.l2Block = Number(a.l2Block);
      }
    } else if (d.eventName === "SwapAttached") {
      counts.SwapAttached++;
      const t = byId.get(id);
      if (t) t.swap = { tx: String(a.swapTx), receivedOut: String(a.receivedOut), receivedVsQuotedBps: String(a.receivedVsQuotedBps), attachTx: l.transactionHash };
    }
  }
  return { tickets: [...byId.values()].sort((x, y) => y.id - x.id), counts };
}

async function build(): Promise<LogView> {
  const empty: LogView = { deployed: false, address: CONTRACTS.log, tickets: [], counts: { TicketStamped: 0, TicketReference: 0, SwapAttached: 0 }, scanned: null, readAt: Date.now() };
  if (!logLive()) return empty;
  const head = await headBlock();
  const read = logReader({ address: CONTRACTS.log, topics: [] });
  const scan = await scanBack<RawLog>(read, Math.max(0, CONTRACTS.block), head, { maxCalls: 40 });
  return { deployed: true, address: CONTRACTS.log, ...foldLogs(scan.logs), scanned: { from: scan.fromBlock, to: scan.toBlock, gaps: scan.gaps, stopped: scan.stopped }, readAt: Date.now() };
}
