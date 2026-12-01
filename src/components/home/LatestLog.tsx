"use client";

import Link from "next/link";
import { CHAIN, shortAddress } from "@/config/brand";
import { CONTRACTS, logLive } from "@/config/contracts";
import { MARKETS } from "@/config/markets.generated";
import { useJson } from "@/lib/useJson";
import { TokenLogo } from "@/components/site/TokenLogo";
import type { LogView } from "@/lib/server/ticketlog";

/* The newest stamped tickets from TorrvaTicketLog, or a plain statement that it is not deployed yet. */
export function LatestLog() {
  const { data, error } = useJson<LogView>(logLive() ? "/api/log" : null, 60_000);
  if (!logLive())
    return (
      <div className="grid gap-3" data-testid="log-off">
        <p className="m-0 text-[15px] text-[#c7cdcc]">TorrvaTicketLog is not deployed yet, so no ticket has been stamped. The dry run on every ticket shows the exact call it would record.</p>
        <Link href="/ticket" className="btn btn-pale btn-sm w-fit">
          Dry run a stamp
        </Link>
      </div>
    );
  if (error && !data) return <p className="tv-warn m-0">{error}</p>;
  if (!data) return <p className="muted m-0">Reading the ticket log…</p>;
  const sym = (a: string) => MARKETS.find((m) => m.token === a)?.id ?? shortAddress(a);
  return (
    <div className="grid gap-2" data-testid="log-latest">
      <span className="faint text-[12px]">
        {data.counts.TicketStamped} stamped · {data.counts.SwapAttached} with a swap attached ·{" "}
        <a className="link" href={`${CHAIN.explorer}/address/${CONTRACTS.log}?tab=logs`} target="_blank" rel="noreferrer">
          events on the explorer
        </a>
      </span>
      {data.tickets.slice(0, 4).map((t) => (
        <Link key={t.id} href={`/log#ticket-${t.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-white/5 px-3 py-2 text-[13.5px] hover:border-[rgba(203,255,0,.3)]">
          <span className="tsym">
            <TokenLogo symbol={MARKETS.find((m) => m.token === t.tokenOut)?.id} size={20} />
            <span>
              #{t.id} · ${(Number(t.amountIn) / 1e6).toLocaleString("en-US")} into {sym(t.tokenOut)}
            </span>
          </span>
          <span className="num faint">{(Number(t.gapBps) / 100).toFixed(2)}%</span>
        </Link>
      ))}
      {data.tickets.length === 0 ? <p className="muted m-0">No ticket stamped yet.</p> : null}
    </div>
  );
}
