"use client";

import Link from "next/link";
import { CHAIN, shortAddress } from "@/config/brand";
import { TokenLogo } from "@/components/site/TokenLogo";
import { e18ToNumber } from "@/lib/ticket/math";
import { money, pct } from "@/lib/ticket/format";
import { sessionOf } from "@/lib/ticket/session";
import { useJson } from "@/lib/useJson";
import type { Board as BoardData } from "@/lib/server/board";

/* The markets board: every quoted stock token, its screen price and the price a $1,000 buy really gets, both against the reference. */
export function Board() {
  const { data, error, loading } = useJson<{ board: BoardData }>("/api/markets?board=1", 90_000);
  const b = data?.board;
  const now = b?.readAt ?? 0;
  return (
    <div className="panel overflow-hidden" data-testid="board">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <span className="tv-label">$1,000 buy on each token&apos;s best Uniswap v3 USDG pool for that size</span>
        <span className="faint text-[12px]">
          {b ? `Block ${b.block?.toLocaleString("en-US")} · lens ${b.lensMode === "deployed" ? "deployed" : "by state override"}` : loading ? "Reading the chain…" : (error ?? "")}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl min-w-[760px]">
          <thead>
            <tr>
              <th>Token</th>
              <th className="r">Reference</th>
              <th>Reference time</th>
              <th className="r">On screen</th>
              <th className="r">Screen gap</th>
              <th className="r">$1,000 pays</th>
              <th className="r">Gap at $1,000</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(b?.rows ?? []).map((r) => {
              const l = r.lens;
              const ref = l && l.ref.ok ? e18ToNumber(BigInt(l.referenceE18)) : null;
              const spot = l ? e18ToNumber(BigInt(l.spotPriceE18)) : null;
              const eff = l && l.legs[0]?.ok ? e18ToNumber(BigInt(l.effectivePriceE18[0])) : null;
              const gap = l && l.legs[0]?.ok && l.ref.ok ? Number(l.gapBps[0]) / 100 : null;
              const sgap = l && l.ref.ok ? Number(l.spotGapBps) / 100 : null;
              const ses = l && l.ref.ok ? sessionOf(r.feedMode as "24/5", l.ref.updatedAt, now) : null;
              return (
                <tr key={r.id} data-testid="board-row">
                  <td>
                    <span className="tsym">
                      <TokenLogo symbol={r.id} size={26} />
                      <span>
                        <span className="font-medium">{r.id}</span> <span className="faint text-[12px]">{r.label}</span>
                        <a className="faint num block text-[11px] hover:text-white" href={`${CHAIN.explorer}/address/${r.pool}`} target="_blank" rel="noreferrer">
                          pool {shortAddress(r.pool)} · {r.fee / 10_000}%
                        </a>
                      </span>
                    </span>
                  </td>
                  <td className="r num">{money(ref)}</td>
                  <td className="text-[12px]">{ses ? <span className={ses.state === "live" ? "lime" : "faint"}>{ses.label}</span> : <span className="faint">{r.error ?? "—"}</span>}</td>
                  <td className="r num">{money(spot)}</td>
                  <td className={`r num ${sgap !== null && sgap > 0 ? "pos" : "neg"}`}>{pct(sgap)}</td>
                  <td className="r num">{money(eff)}</td>
                  <td className={`r num ${gap !== null && gap > 0 ? "pos" : "neg"}`}>{pct(gap)}</td>
                  <td className="r">
                    <Link className="link text-[12.5px]" href={`/ticket?t=${r.id}&usd=1000`}>
                      Ticket
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="faint m-0 p-5 text-[12px]">
        Gap = (price - reference) ÷ reference, before the network fee (the ticket adds it). Negative = cheaper than the reference. Prices are estimates at the block
        shown; a round marked Last close or Older round may be hours old. Not financial advice.
      </p>
    </div>
  );
}
