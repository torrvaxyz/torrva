"use client";

import { useState } from "react";
import Link from "next/link";
import { encodeFunctionData, type Hex } from "viem";
import { CHAIN, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, logLive } from "@/config/contracts";
import { MARKETS } from "@/config/markets.generated";
import { LOG_ABI, TRANSFER_TOPIC } from "@/lib/abi";
import { explain, read, rpcCall, waitForReceipt } from "@/lib/client";
import { money, pct, tokens } from "@/lib/ticket/format";
import { reasonsOf } from "@/lib/ticket/reasons";
import { useJson } from "@/lib/useJson";
import type { LoggedTicket, LogView } from "@/lib/server/ticketlog";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { TokenLogo } from "@/components/site/TokenLogo";

/*
 * The public ticket log: every stamped ticket (from the contract's events, whole history) with its reference round, and the swap its
 * author attached later. The received amount is the author's statement; this page reads the swap's receipt and says whether the
 * token transfers to the author match it.
 */

const symOf = (a: string) => MARKETS.find((m) => m.token === a.toLowerCase());

/** Sum of `token` transferred to `to` in a transaction's receipt (raw units), or null when the receipt is unreadable. */
export async function receivedInTx(tx: string, token: string, to: string): Promise<bigint | null> {
  const r = await rpcCall<{ status: string; logs: { address: string; topics: string[]; data: string }[] } | null>("eth_getTransactionReceipt", [tx]).catch(() => null);
  if (!r || r.status !== "0x1") return null;
  let sum = 0n;
  for (const l of r.logs) {
    if (l.address.toLowerCase() !== token.toLowerCase() || l.topics[0] !== TRANSFER_TOPIC || l.topics.length < 3) continue;
    if (`0x${l.topics[2].slice(-40)}`.toLowerCase() !== to.toLowerCase()) continue;
    sum += BigInt(l.data);
  }
  return sum;
}

function ReceiptCheck({ t }: { t: LoggedTicket }) {
  const [res, setRes] = useState<string | null>(null);
  if (!t.swap) return null;
  const swap = t.swap;
  return (
    <span>
      <button
        type="button"
        className="tv-btn ghost"
        onClick={async () => {
          setRes("Reading the receipt…");
          const got = await receivedInTx(swap.tx, t.tokenOut, t.author);
          if (got === null) setRes("Receipt not found or the swap failed.");
          else setRes(got === BigInt(swap.receivedOut) ? "Receipt matches the stated amount." : `Receipt shows ${tokens(Number(got) / 1e18, symOf(t.tokenOut)?.id ?? "")}, not the stated amount.`);
        }}
      >
        Check against the receipt
      </button>{" "}
      {res ? <span className="text-[12.5px] text-[#c7cdcc]">{res}</span> : null}
    </span>
  );
}

function Attach({ t }: { t: LoggedTicket }) {
  const wallet = useWallet();
  const [tx, setTx] = useState("");
  const [amount, setAmount] = useState<bigint | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  if (!wallet.address || wallet.address.toLowerCase() !== t.author || t.swap) return null;
  async function check() {
    setNote(null);
    setAmount(null);
    if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) return setNote("Paste a transaction hash (0x + 64 hex).");
    const got = await receivedInTx(tx, t.tokenOut, t.author);
    if (got === null || got === 0n) return setNote("That transaction sent no tokens of this ticket to your address.");
    setAmount(got);
    const bits = await read<bigint>({ to: CONTRACTS.log, abi: LOG_ABI, fn: "checkAttach", args: [BigInt(t.id), t.author, tx, got] }).catch(() => null);
    if (bits === null) setNote(`Receipt: ${tokens(Number(got) / 1e18, symOf(t.tokenOut)?.id ?? "")} received. Could not pre-check the contract.`);
    else if (bits !== 0n) setNote(`The log would refuse: ${reasonsOf(bits).map((r) => r.text.toLowerCase()).join("; ")}.`);
    else setNote(`Receipt: ${tokens(Number(got) / 1e18, symOf(t.tokenOut)?.id ?? "")} received. checkAttach = 0, ready to record.`);
  }
  async function attach() {
    if (amount === null) return;
    setBusy(true);
    try {
      const data = encodeFunctionData({ abi: LOG_ABI, functionName: "attachSwap", args: [BigInt(t.id), tx as Hex, amount] });
      const h = await wallet.sendTransaction({ to: CONTRACTS.log, data });
      const r = await waitForReceipt(h, 300_000);
      if (!r.ok) throw new Error("The transaction reverted.");
      setDone(h);
    } catch (e) {
      setNote(explain(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-3 grid gap-2 rounded-2xl border border-white/5 p-3" data-testid="attach">
      <span className="tv-label">Attach the swap you made (author only, within 7 days)</span>
      <div className="flex flex-wrap gap-2">
        <input className="input num min-w-0 flex-1 text-[12px]" placeholder="0x… swap transaction hash" value={tx} onChange={(e) => setTx(e.target.value.trim())} />
        <button type="button" className="btn btn-pale btn-sm" onClick={check}>
          Read receipt
        </button>
        <button type="button" className="btn btn-lime btn-sm" disabled={amount === null || busy} onClick={attach}>
          {busy ? "Waiting…" : "Attach"}
        </button>
      </div>
      {note ? <span className="text-[12.5px] text-[#c7cdcc]">{note}</span> : null}
      {done ? (
        <a className="link text-[13px]" href={explorerTx(done)} target="_blank" rel="noreferrer">
          Attached. Transaction
        </a>
      ) : null}
    </div>
  );
}

export function LogBoard() {
  const { data, error } = useJson<LogView>(logLive() ? "/api/log" : null, 30_000);
  const { open } = useWalletModal();
  const wallet = useWallet();
  if (!logLive())
    return (
      <div className="panel p-8 text-center" data-testid="log-off">
        <p className="m-0 text-[16px]">TorrvaTicketLog is not deployed yet, so the log is empty.</p>
        <p className="muted mx-auto mt-2 max-w-xl text-[14px]">
          When it is, every stamped ticket appears here from the contract&apos;s own events. Until then the dry run on any ticket shows the exact stamp() call and what the
          contract would answer.
        </p>
        <Link href="/ticket" className="btn btn-pale btn-sm mt-5">
          Dry run a stamp
        </Link>
      </div>
    );
  if (!data) return <p className="muted">{error ?? "Reading the ticket log…"}</p>;
  return (
    <div className="grid gap-4" data-testid="log-list">
      <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
        <span className="muted">
          {data.counts.TicketStamped} stamped · {data.counts.SwapAttached} with a swap attached
          {data.scanned && data.scanned.gaps.length ? ` · ${data.scanned.gaps.length} block range(s) not read yet` : ""}
        </span>
        <span className="flex gap-2">
          <a className="link" href={`${CHAIN.explorer}/address/${CONTRACTS.log}?tab=logs`} target="_blank" rel="noreferrer">
            Events on the explorer
          </a>
          {!wallet.address ? (
            <button type="button" className="tv-btn ghost" onClick={open}>
              Connect to attach a swap
            </button>
          ) : null}
        </span>
      </div>
      {data.tickets.length === 0 ? <div className="panel p-6 text-center text-[#9aa0a0]">No ticket stamped yet.</div> : null}
      {data.tickets.map((t) => {
        const m = symOf(t.tokenOut);
        const out = Number(t.quotedOut) / 1e18;
        const usd = Number(t.amountIn) / 1e6;
        const ref = t.refAnswer && t.refDecimals !== null ? Number(t.refAnswer) / 10 ** t.refDecimals : null;
        return (
          <article key={t.id} id={`ticket-${t.id}`} className="ticket" data-testid="log-ticket">
            <div className="ticket-head">
              <div className="flex min-w-0 items-start gap-3">
                <TokenLogo symbol={m?.id} size={40} className="mt-0.5" />
                <div className="min-w-0">
                  <span className="tv-label">Ticket #{t.id} · block {t.block.toLocaleString("en-US")}</span>
                  <h3 className="h3 mt-1">
                    {money(usd)} into {m?.id ?? shortAddress(t.tokenOut)}
                  </h3>
                  <span className="faint text-[12px]">by {shortAddress(t.author)}</span>
                </div>
              </div>
              <span className={`stamp ${Number(t.gapBps) > 0 ? "bad" : ""}`}>
                <small>gap</small>
                <b>{pct(Number(t.gapBps) / 100)}</b>
              </span>
            </div>
            <div className="ticket-body text-[14px]">
              <div className="li">
                <span className="k">Quoted on chain</span>
                <span className="lead-dots" />
                <span className="v">
                  <span className="tsym">
                    <TokenLogo symbol={m?.id} size={18} />
                    {tokens(out, m?.id ?? "")}
                  </span>
                </span>
              </div>
              <div className="li">
                <span className="k">Price per token (pool only)</span>
                <span className="lead-dots" />
                <span className="v">{money(Number(BigInt(t.effectivePriceE18) / 10n ** 12n) / 1e6)}</span>
              </div>
              <div className="li">
                <span className="k">Reference</span>
                <span className="lead-dots" />
                <span className="v">
                  {money(ref)}
                  {t.refUpdatedAt ? <span className="sub">round …{(t.roundId ?? "").slice(-6)} · {new Date(t.refUpdatedAt * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC</span> : null}
                </span>
              </div>
              <div className="li total">
                <span className="k">Swap attached</span>
                <span className="lead-dots" />
                <span className="v">
                  {t.swap ? (
                    <>
                      {tokens(Number(t.swap.receivedOut) / 1e18, m?.id ?? "")} ({pct(Number(t.swap.receivedVsQuotedBps) / 100)} vs quote)
                    </>
                  ) : (
                    "none yet"
                  )}
                </span>
              </div>
              <Attach t={t} />
            </div>
            <div className="ticket-stub flex flex-wrap gap-x-4 gap-y-2">
              <a className="link" href={explorerTx(t.tx)} target="_blank" rel="noreferrer">
                Stamp transaction
              </a>
              {t.swap ? (
                <a className="link" href={explorerTx(t.swap.tx)} target="_blank" rel="noreferrer">
                  Swap transaction
                </a>
              ) : null}
              <ReceiptCheck t={t} />
            </div>
          </article>
        );
      })}
    </div>
  );
}
