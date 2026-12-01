import { CHAIN, shortAddress } from "@/config/brand";
import { clock, gapWords, money, pct, tokens, usdSize } from "@/lib/ticket/format";
import type { Ticket } from "@/lib/ticket/ticket";
import { TokenLogo } from "@/components/site/TokenLogo";

/*
 * The printed quote ticket. Server-safe (no hooks), so a ticket also renders without JavaScript. Rows carry .pr so they type in
 * one by one under [data-print] (MOTION.txt); the stamp lands last.
 */

function Row({ k, v, sub, total = false, testid, tone }: { k: string; v: React.ReactNode; sub?: React.ReactNode; total?: boolean; testid?: string; tone?: "pos" | "neg" }) {
  return (
    <div className={`li pr ${total ? "total" : ""}`} data-testid={testid}>
      <span className="k">{k}</span>
      <span className="lead-dots" aria-hidden="true" />
      <span className={`v ${tone ?? ""}`}>
        {v}
        {sub ? <span className="sub">{sub}</span> : null}
      </span>
    </div>
  );
}

export function PriceBars({ t }: { t: Ticket }) {
  const ref = t.reference?.priceUsd ?? null;
  const vals = [ref, t.spotUsd, t.effectiveAfterFeeUsd].filter((x): x is number => typeof x === "number" && x > 0);
  if (vals.length < 2) return null;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || hi * 0.01;
  // Bars start from a floor below the lowest value so small gaps stay visible.
  const floor = lo - span * 1.5;
  const w = (v: number | null) => (v === null ? "0%" : `${Math.max(4, Math.min(100, ((v - floor) / (hi - floor)) * 100)).toFixed(1)}%`);
  return (
    <div className="grid gap-2.5" data-testid="price-bars">
      {ref !== null ? (
        <div className="pbar">
          <span className="muted">Reference</span>
          <span className="track">
            <span className="fill ref block" style={{ ["--w" as string]: w(ref) }} />
          </span>
          <span className="num">{money(ref)}</span>
        </div>
      ) : null}
      {t.spotUsd !== null ? (
        <div className="pbar">
          <span className="muted">On screen</span>
          <span className="track">
            <span className="fill screen block" style={{ ["--w" as string]: w(t.spotUsd) }} />
          </span>
          <span className="num">{money(t.spotUsd)}</span>
        </div>
      ) : null}
      <div className="pbar">
        <span className="muted">You pay</span>
        <span className="track">
          <span className="fill block" style={{ ["--w" as string]: w(t.effectiveAfterFeeUsd) }} />
        </span>
        <span className="num">{money(t.effectiveAfterFeeUsd)}</span>
      </div>
    </div>
  );
}

export function TicketView({ t, compact = false, printKey }: { t: Ticket; compact?: boolean; printKey?: string }) {
  const sim = t.kind === "simulation";
  const sym = sim ? "tokens" : t.symbol;
  const tone = t.gapPct === null ? undefined : t.gapPct > 0.005 ? "pos" : t.gapPct < -0.005 ? "neg" : undefined;
  if (t.error) {
    return (
      <div className="ticket" data-testid="ticket" data-kind={t.kind}>
        <div className="ticket-head">
          <div className="flex min-w-0 items-start gap-3">
            <TokenLogo symbol={t.symbol} size={40} className="mt-0.5" />
            <div className="min-w-0">
              <span className="tv-label">Quote ticket · {t.symbol}</span>
              <h3 className="h3 mt-1">{usdSize(t.sizeUsd)} into {t.symbol}</h3>
            </div>
          </div>
          <span className="stamp bad">
            <b>NO QUOTE</b>
          </span>
        </div>
        <div className="ticket-body">
          <p className="m-0 text-[14px] text-[#c7cdcc]" data-testid="ticket-error">
            {t.error}
          </p>
          {t.otherPools.length ? (
            <ul className="mt-3 grid gap-1 p-0 text-[12.5px] text-[#9aa0a0]">
              {t.otherPools.map((p) => (
                <li key={p.address} className="list-none">
                  Pool {shortAddress(p.address)} ({p.fee / 10_000}%): {p.note}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    );
  }
  return (
    <div className="ticket" data-testid="ticket" data-kind={t.kind} data-print key={printKey}>
      <div className="ticket-head">
        <div className="flex min-w-0 items-start gap-3">
          <TokenLogo symbol={sim ? null : t.symbol} size={40} className="mt-0.5" />
          <div className="min-w-0">
            <span className="tv-label">Quote ticket · {sim ? "simulation" : `${t.symbol} · ${t.label}`}</span>
            <h3 className="h3 mt-1">
              {money(t.sizeUsd)} into {sim ? "a sample stock token" : t.symbol}
            </h3>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {sim ? (
                <span className="badge warn" data-testid="sim-badge">
                  Simulation · sample data, not a market
                </span>
              ) : (
                <span className="badge lime" data-testid="live-badge">
                  <span className="live-dot" /> Read on chain{t.block ? ` at block ${t.block.toLocaleString("en-US")}` : ""}
                </span>
              )}
              {t.partial ? <span className="badge red">The pool cannot fill the whole size</span> : null}
            </div>
          </div>
        </div>
        <span className={`stamp ${tone === "pos" ? "bad" : ""}`} data-testid="ticket-stamp">
          <small>gap</small>
          <b>{pct(t.gapPct)}</b>
          <small>{gapWords(t.gapPct)}</small>
        </span>
      </div>
      <div className="ticket-body">
        <Row k="You pay" v={<span className="tsym"><TokenLogo symbol="USDG" size={18} />{`${money(t.sizeUsd)} USDG`}</span>} sub={sim ? "Sample amount from the example." : `1 USDG counted as $1${t.usdgUsd ? ` (USDG / USD feed: ${t.usdgUsd.toFixed(4)})` : ""}.`} testid="row-pay" />
        <Row
          k="Tokens received"
          v={<span className="tsym"><TokenLogo symbol={sim ? null : t.symbol} size={18} />{tokens(t.tokensOut, sym)}</span>}
          sub={sim ? "Sample quote: 10 tokens for $1,000." : t.pool ? `Uniswap v3 pool ${shortAddress(t.pool.address)}, pool fee ${t.pool.feePct} included. Estimate for this block.` : null}
          testid="row-out"
        />
        <Row
          k="Network fee"
          v={sim ? "not in the example" : <span className="tsym"><TokenLogo symbol="ETH" size={18} />{money(t.networkFee.usd)}</span>}
          sub={
            sim
              ? "The example leaves the network fee out."
              : `${t.networkFee.gasUnits.toLocaleString("en-US")} gas × ${t.networkFee.gasPriceGwei.toFixed(4)} gwei × ETH ${money(t.networkFee.ethUsd)} (Chainlink).`
          }
          testid="row-fee"
        />
        {!compact ? <Row k="Price per token, pool only" v={money(t.effectiveUsd)} testid="row-eff" /> : null}
        <Row k="Price per token you pay" v={money(t.effectiveAfterFeeUsd)} sub={sim ? "$1,000 ÷ 10 tokens." : "(amount + network fee) ÷ tokens received."} total testid="row-eff-fee" />
        <Row
          k="Reference price"
          v={money(t.reference?.priceUsd)}
          sub={
            t.reference ? (
              <>
                <span className={t.reference.session.state === "live" || t.reference.session.state === "always" ? "lime" : ""} data-testid="ref-session">
                  {t.reference.session.label}
                </span>
                {sim ? "" : ` · ${t.reference.description} · round ${t.reference.roundId.length > 8 ? `…${t.reference.roundId.slice(-6)}` : t.reference.roundId} · ${clock(t.reference.updatedAt)}`}
              </>
            ) : (
              "No Chainlink reference for this token."
            )
          }
          testid="row-ref"
        />
        {t.always && !compact ? <Row k="24/7 feed" v={money(t.always.priceUsd)} sub={`${t.always.session.label} · ${t.always.description} · ${clock(t.always.updatedAt)}`} testid="row-247" /> : null}
        <Row k="Price on screen" v={money(t.spotUsd)} sub={`The pool's mid price, what a price board shows: ${pct(t.spotGapPct)} vs the reference.`} testid="row-spot" />
        <Row
          k="Gap after fees"
          v={
            <>
              {pct(t.gapPct)} · {money(t.gapUsd, { sign: true })}
            </>
          }
          sub={t.gapUsd === null ? null : t.gapUsd > 0 ? `You pay ${money(t.gapUsd)} more than ${tokens(t.tokensOut, sym)} at the reference price.` : `You pay ${money(-t.gapUsd)} less than ${tokens(t.tokensOut, sym)} at the reference price.`}
          total
          tone={tone}
          testid="row-gap"
        />
        {t.reference && !compact ? <p className="faint m-0 mt-2 text-[12px]">{t.reference.session.detail}</p> : null}
      </div>
      <div className="ticket-stub flex flex-wrap items-center gap-x-4 gap-y-1">
        {sim ? (
          <span>Simulation from the order&apos;s example. Simulated numbers are not market results.</span>
        ) : (
          <>
            <span>
              Lens: {t.lens.mode === "deployed" ? "TorrvaQuoteLens" : "TorrvaQuoteLens code by state override (not deployed yet)"}
            </span>
            {t.l2Block ? <span>L2 block {t.l2Block.toLocaleString("en-US")}</span> : null}
            <span data-testid="cross-check" className={t.crossCheck.ok ? "lime" : "tv-warn"}>
              {t.crossCheck.ok ? `Math matches the lens (${t.crossCheck.checked} values checked in this browser)` : `Math check: ${t.crossCheck.mismatches.length} mismatch(es)`}
            </span>
            {t.pool ? (
              <a className="link" href={`${CHAIN.explorer}/address/${t.pool.address}`} target="_blank" rel="noreferrer">
                Pool on explorer
              </a>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
