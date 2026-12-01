"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { decodeEventLog, encodeFunctionData, keccak256, toHex, type Hex } from "viem";
import { CHAIN, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, logLive } from "@/config/contracts";
import { LADDER_USD, USDG } from "@/config/dex";
import { MARKETS } from "@/config/markets.generated";
import { LOG_ABI } from "@/lib/abi";
import { explain, waitForReceipt } from "@/lib/client";
import { money, pct, tokens, usdSize } from "@/lib/ticket/format";
import { simulationQuote } from "@/lib/ticket/simulation";
import { buildTicket, type Ticket } from "@/lib/ticket/ticket";
import type { QuoteResponse } from "@/lib/ticket/types";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { PriceBars, TicketView } from "@/components/ticket/TicketView";
import { Frame } from "@/components/site/Frame";
import { PairLogos, TokenLogo } from "@/components/site/TokenLogo";
import { TokenPicker } from "@/components/ticket/TokenPicker";

/*
 * The ticket counter: pick a stock token and a USD amount (or the order's labelled simulation), and print a quote ticket from
 * /api/quote. The browser rebuilds every number from the lens's raw answer and checks it against the lens's own arithmetic.
 * No wallet is needed; stamping the ticket on TorrvaTicketLog is optional and opens the wallet only after a dry run passes.
 */

const STEPS = ["Reference round", "Pools for this size", "Gas and L1 part", "Math check in this browser"];

type Dry = { to: string; deployed: boolean; from: string; function: string; args: Record<string, string>; calldata: string; reasons: string; reasonTexts: string[]; stampReturns: string | null; block: string };

export function ticketHash(t: Ticket, q: QuoteResponse | null): Hex {
  const pool = q?.pools.find((p) => p.address === t.pool?.address);
  const canon = { symbol: t.symbol, sizeUsd: t.sizeUsd, pool: t.pool?.address ?? null, out: pool?.lens?.legs[0]?.amountOut ?? null, block: t.block, round: t.reference?.roundId ?? null };
  return keccak256(toHex(JSON.stringify(canon)));
}

export function TicketCounter({ initial }: { initial: { t: string; usd: number; sim: boolean } }) {
  const [market, setMarket] = useState(initial.t);
  const [usd, setUsd] = useState(String(initial.usd));
  const [sim, setSim] = useState(initial.sim);
  const [q, setQ] = useState<QuoteResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(-1);
  const [ms, setMs] = useState<number | null>(null);
  const runId = useRef(0);

  const ticket = useMemo(() => (sim ? buildTicket(simulationQuote()) : q ? buildTicket(q) : null), [sim, q]);

  const run = useCallback(async (m: string, amount: string, simulate: boolean) => {
    const id = ++runId.current;
    setErr(null);
    const n = Number(amount);
    const url = new URL(window.location.href);
    url.searchParams.set("t", m);
    url.searchParams.set("usd", String(n || 1000));
    if (simulate) url.searchParams.set("sim", "1");
    else url.searchParams.delete("sim");
    window.history.replaceState(null, "", url.toString());
    if (simulate) {
      setQ(null);
      setStep(STEPS.length);
      return;
    }
    if (!(n >= 1 && n <= 1_000_000)) {
      setErr("Type an amount from $1 to $1,000,000.");
      return;
    }
    setBusy(true);
    setStep(0);
    const t0 = performance.now();
    const ticker = window.setInterval(() => setStep((s) => (s < 2 ? s + 1 : s)), 450);
    try {
      const res = await fetch(`/api/quote?t=${encodeURIComponent(m)}&usd=${encodeURIComponent(String(n))}`, { cache: "no-store" });
      const body = (await res.json().catch(() => null)) as (QuoteResponse & { error?: string }) | null;
      if (id !== runId.current) return;
      if (!res.ok || !body || body.error) throw new Error(body?.error ?? `The quote failed (${res.status}).`);
      setQ(body);
      setMs(Math.round(performance.now() - t0));
      setStep(STEPS.length);
    } catch (e) {
      if (id === runId.current) {
        setErr(e instanceof Error ? e.message : "The quote failed.");
        setStep(-1);
      }
    } finally {
      window.clearInterval(ticker);
      if (id === runId.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    // First ticket on arrival: started after paint, so the page shows the counter at once.
    const id = window.setTimeout(() => run(initial.t, String(initial.usd), initial.sim), 0);
    return () => window.clearTimeout(id);
  }, [run, initial.t, initial.usd, initial.sim]);

  const current = MARKETS.find((m) => m.id === market);

  return (
    <div className="grid gap-8" data-testid="ticket-counter">
      <Frame className="rounded-none px-5 py-6 sm:px-8 sm:py-8" mid={false}>
        <form
          className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] lg:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            setSim(false);
            run(market, usd, false);
          }}
        >
          <div className="field">
            <label htmlFor="mk">Stock token on {CHAIN.name}</label>
            <TokenPicker id="mk" value={market} onChange={setMarket} />
          </div>
          <div className="field">
            <label htmlFor="amt">You pay (USDG, counted as USD)</label>
            <div className="amt-wrap">
              <TokenLogo symbol="USDG" size={24} />
              <input id="amt" className="input num" inputMode="decimal" value={usd} onChange={(e) => setUsd(e.target.value.replace(/[^0-9.]/g, "").slice(0, 10))} data-testid="usd-input" />
            </div>
          </div>
          <button type="submit" className="btn btn-lime" disabled={busy} data-testid="print">
            {busy ? "Printing…" : "Print ticket"}
          </button>
          <div className="flex flex-wrap items-center gap-3 lg:col-span-3">
            <div className="seg" role="group" aria-label="Amount presets">
              {LADDER_USD.map((s) => (
                <button key={s} type="button" aria-pressed={!sim && Number(usd) === s} onClick={() => (setUsd(String(s)), setSim(false), run(market, String(s), false))}>
                  {usdSize(s)}
                </button>
              ))}
              <button type="button" aria-pressed={sim} onClick={() => (setSim(true), run(market, usd, true))} data-testid="sim-toggle">
                Order example (simulation)
              </button>
            </div>
            {current ? (
              <span className="faint text-[12px]">
                Token {shortAddress(current.token)} · {current.pools.length} Uniswap v3 USDG pool{current.pools.length > 1 ? "s" : ""} · Chainlink {current.feeds.map((f) => f.mode).join(" + ")}
              </span>
            ) : null}
          </div>
        </form>
        <div className="pipe mt-7" aria-label="Read steps">
          {busy ? <span className="runner" aria-hidden="true" /> : null}
          {STEPS.map((s, i) => (
            <div key={s} className={`st ${step > i || (step === STEPS.length && i < STEPS.length) ? "done" : ""}`}>
              {s}
              {i === STEPS.length - 1 && ms !== null && !sim ? <span className="faint block text-[11px]">{ms} ms total</span> : null}
            </div>
          ))}
        </div>
      </Frame>

      {err ? (
        <p className="tv-alert m-0" role="alert" data-testid="quote-error">
          {err}
        </p>
      ) : null}

      {ticket ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <TicketView t={ticket} printKey={`${ticket.kind}-${ticket.symbol}-${ticket.sizeUsd}-${ticket.block}`} />
          <div className="grid content-start gap-6">
            <div className="panel p-5" data-reveal>
              <span className="tv-label">Reference, screen and what you pay</span>
              <div className="mt-4">
                <PriceBars t={ticket} />
              </div>
              <p className="faint m-0 mt-3 text-[12px]">
                The screen price is the pool&apos;s mid price. What you pay includes the pool fee, the price impact of your size and the network fee.
              </p>
            </div>
            <Ladder t={ticket} />
          </div>
        </div>
      ) : (
        <div className="panel p-8 text-center text-[#9aa0a0]">{busy ? "Reading the chain…" : "Print a ticket to see it here."}</div>
      )}

      {ticket && !ticket.error && ticket.kind === "live" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <PoolsTable t={ticket} />
          <StampPanel t={ticket} q={q} />
        </div>
      ) : null}
    </div>
  );
}

function Ladder({ t }: { t: Ticket }) {
  const rows = [...t.ladder].sort((a, b) => a.sizeUsd - b.sizeUsd);
  const maxGap = Math.max(0.05, ...rows.map((r) => Math.abs(r.gapPct ?? 0)));
  return (
    <div className="panel p-5" data-testid="ladder">
      <div className="flex items-center justify-between gap-2">
        <span className="tv-label">Size ladder · same pool, same block</span>
        {t.kind === "simulation" ? <span className="badge warn">sample</span> : null}
      </div>
      <div className="mt-3 grid gap-3" data-rows>
        {rows.map((r) => (
          <div key={r.sizeUsd} className="grid gap-1.5" data-testid="ladder-row">
            <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
              <span>
                <span className="num">{usdSize(r.sizeUsd)}</span>
                <span className="faint"> → {r.ok ? tokens(r.tokensOut, t.kind === "simulation" ? "tokens" : t.symbol) : "no quote"}</span>
              </span>
              <span className="num">
                {money(r.effectiveAfterFeeUsd)} <span className={r.gapPct !== null && r.gapPct > 0 ? "pos" : "neg"}>{pct(r.gapPct)}</span>
              </span>
            </div>
            <span className="track block h-1.5 overflow-hidden rounded-full bg-white/5">
              <span className="block h-full rounded-full" style={{ width: `${Math.max(3, (Math.abs(r.gapPct ?? 0) / maxGap) * 100)}%`, background: r.gapPct !== null && r.gapPct > 0 ? "linear-gradient(90deg,#5a2a33,#f0506e)" : "linear-gradient(90deg,#4d6100,#cbff00)", transition: "width .6s cubic-bezier(.2,.7,.2,1)" }} />
            </span>
            {r.partial ? <span className="tv-warn text-[12px]">The pool could not fill this whole size.</span> : null}
          </div>
        ))}
      </div>
      <p className="faint m-0 mt-3 text-[12px]">Bars show the gap after fees to the reference; longer = further from it. A bigger order moves the pool price more.</p>
    </div>
  );
}

function PoolsTable({ t }: { t: Ticket }) {
  return (
    <div className="panel overflow-hidden" data-testid="pools">
      <div className="p-5 pb-2">
        <span className="tv-label">Pools quoted for {usdSize(t.sizeUsd)}</span>
        <p className="faint m-0 mt-1 text-[12px]">Every Uniswap v3 {t.symbol}/USDG pool from the factory, quoted at the same block. The ticket uses the one that returns the most tokens.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>Pool</th>
              <th>Fee</th>
              <th className="r">Tokens out</th>
            </tr>
          </thead>
          <tbody>
            {t.pool ? (
              <tr>
                <td>
                  <PairLogos base={t.symbol} size={18} />{" "}
                  <a className="link num" href={`${CHAIN.explorer}/address/${t.pool.address}`} target="_blank" rel="noreferrer">
                    {shortAddress(t.pool.address)}
                  </a>{" "}
                  <span className="badge lime">used</span>
                </td>
                <td className="num">{t.pool.feePct}</td>
                <td className="r num">{tokens(t.tokensOut, t.symbol)}</td>
              </tr>
            ) : null}
            {t.otherPools.map((p) => (
              <tr key={p.address}>
                <td>
                  <PairLogos base={t.symbol} size={18} />{" "}
                  <a className="link num" href={`${CHAIN.explorer}/address/${p.address}`} target="_blank" rel="noreferrer">
                    {shortAddress(p.address)}
                  </a>
                </td>
                <td className="num">{p.fee / 10_000}%</td>
                <td className="r num">{p.tokensOut === null ? <span className="faint">{p.note}</span> : tokens(p.tokensOut, t.symbol)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="faint m-0 p-5 pt-3 text-[12px]">
        Other venues (Uniswap v4 pools, other DEXes) are not quoted by this version. Swapping is not part of Torrva: it is a Concept. Compare here, swap where you choose.
      </p>
    </div>
  );
}

function StampPanel({ t, q }: { t: Ticket; q: QuoteResponse | null }) {
  const wallet = useWallet();
  const { open } = useWalletModal();
  const [dry, setDry] = useState<Dry | null>(null);
  const [dryErr, setDryErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: number | null; tx: string } | null>(null);
  const hash = ticketHash(t, q);
  const market = MARKETS.find((m) => m.id === t.symbol);

  async function dryRun() {
    setDryErr(null);
    setDry(null);
    try {
      const res = await fetch(`/api/dryrun?t=${t.symbol}&usd=${t.sizeUsd}&hash=${hash}&pool=${t.pool?.address ?? ""}`, { cache: "no-store" });
      const body = (await res.json()) as Dry & { error?: string };
      if (!res.ok || body.error) throw new Error(body.error ?? "Dry run failed.");
      setDry(body);
    } catch (e) {
      setDryErr(e instanceof Error ? e.message : "Dry run failed.");
    }
  }

  async function stamp() {
    if (!market) return;
    setErr(null);
    setBusy(true);
    setSlow(false);
    const slowTimer = window.setTimeout(() => setSlow(true), 60_000);
    try {
      const feed = (market.feeds.find((f) => f.mode === "24/5") ?? market.feeds[0]).address;
      const data = encodeFunctionData({ abi: LOG_ABI, functionName: "stamp", args: [(t.pool?.address ?? market.pools[0].address) as Hex, USDG, BigInt(Math.round(t.sizeUsd * 1e6)), feed, hash] });
      const tx = await wallet.sendTransaction({ to: CONTRACTS.log, data });
      const r = await waitForReceipt(tx, 300_000);
      if (!r.ok) throw new Error("The transaction reverted.");
      let id: number | null = null;
      for (const l of r.logs) {
        if (l.address.toLowerCase() !== CONTRACTS.log.toLowerCase()) continue;
        try {
          const ev = decodeEventLog({ abi: LOG_ABI, data: l.data as Hex, topics: l.topics as [Hex, ...Hex[]] });
          if (ev.eventName === "TicketStamped") id = Number((ev.args as unknown as { id: bigint }).id);
        } catch {
          // another event
        }
      }
      setDone({ id, tx });
    } catch (e) {
      setErr(explain(e));
    } finally {
      window.clearTimeout(slowTimer);
      setBusy(false);
    }
  }

  return (
    <div className="panel grid content-start gap-4 p-5" data-testid="stamp-panel">
      <div>
        <span className="tv-label">Stamp this ticket on chain (optional)</span>
        <p className="muted m-0 mt-2 text-[13.5px]">
          TorrvaTicketLog quotes the same pool again inside the transaction (you cannot type the quote), stores it with the Chainlink round and the block, and lets
          you attach the swap you make later. The stamped quote is from the block your transaction lands in, so it can differ slightly from this ticket.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-pale btn-sm" onClick={dryRun} data-testid="dry-run">
          Dry run (no wallet)
        </button>
        {!logLive() ? (
          <span className="badge" data-testid="stamp-off">
            Stamping opens after TorrvaTicketLog is deployed
          </span>
        ) : done ? null : !wallet.address ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={open} data-testid="stamp-connect">
            Connect a wallet to stamp
          </button>
        ) : !wallet.onChain ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={wallet.switchNetwork}>
            Switch to {CHAIN.name}
          </button>
        ) : (
          <button type="button" className="btn btn-lime btn-sm" disabled={busy} onClick={stamp} data-testid="stamp-go">
            {busy ? "Waiting for the receipt…" : "Stamp ticket"}
          </button>
        )}
      </div>
      {slow ? <p className="tv-warn m-0 text-[12.5px]">Still no receipt after 60 s. The wallet may not have broadcast the transaction: check its activity tab, or the explorer for your address.</p> : null}
      {done ? (
        <p className="m-0 text-[14px]" data-testid="stamp-done">
          Stamped{done.id !== null ? ` as ticket #${done.id}` : ""}.{" "}
          <a className="link" href={explorerTx(done.tx)} target="_blank" rel="noreferrer">
            Transaction
          </a>{" "}
          ·{" "}
          <a className="link" href={`/log#ticket-${done.id ?? ""}`}>
            Open in the ticket log
          </a>
        </p>
      ) : null}
      {err ? (
        <p className="tv-alert m-0" role="alert">
          {err}
        </p>
      ) : null}
      {dryErr ? <p className="tv-alert m-0">{dryErr}</p> : null}
      {dry ? (
        <div className="grid gap-2 text-[13px]" data-testid="dry-result">
          <span>
            <span className="badge lime">dry run</span> {dry.deployed ? `TorrvaTicketLog ${shortAddress(dry.to)}` : "TorrvaTicketLog code by state override (not deployed yet)"} at block{" "}
            {Number(dry.block).toLocaleString("en-US")}, from {shortAddress(dry.from)}
          </span>
          <span data-testid="dry-verdict">
            {dry.reasons === "0" ? (
              <span className="lime">checkStamp = 0: stamp() would succeed{dry.stampReturns ? ` and return ticket #${dry.stampReturns}` : ""}.</span>
            ) : (
              <span className="tv-warn">checkStamp = {dry.reasons}: {dry.reasonTexts.join("; ")}.</span>
            )}
          </span>
          <div className="code">
            {dry.function}
            {"\n"}pool {dry.args.pool}
            {"\n"}tokenIn {dry.args.tokenIn} (USDG)
            {"\n"}amountIn {dry.args.amountIn}
            {"\n"}feed {dry.args.feed}
            {"\n"}ticketHash {dry.args.ticketHash}
            {"\n\n"}calldata {dry.calldata}
          </div>
        </div>
      ) : null}
    </div>
  );
}
