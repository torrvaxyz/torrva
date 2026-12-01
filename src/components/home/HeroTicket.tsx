"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { simulationQuote } from "@/lib/ticket/simulation";
import { buildTicket } from "@/lib/ticket/ticket";
import type { QuoteResponse } from "@/lib/ticket/types";
import { TicketView } from "@/components/ticket/TicketView";

/*
 * The big mock under the hero (reference: the product dashboard in a glowing frame). Ours prints two real things in turn: the
 * live NVDA ticket for $1,000 read from the chain, and the order's example as a labelled simulation. Cycles every 8 s, paused on
 * hover and in a hidden tab. Before the live read arrives (or without JavaScript) the simulation is shown.
 */
export function HeroTicket() {
  const [live, setLive] = useState<QuoteResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [showSim, setShowSim] = useState(false);
  const [hover, setHover] = useState(false);

  useEffect(() => {
    let dead = false;
    fetch("/api/quote?t=NVDA&usd=1000", { cache: "no-store" })
      .then((r) => r.json())
      .then((b: QuoteResponse & { error?: string }) => {
        if (dead) return;
        if (b && !b.error && b.kind === "live") setLive(b);
        else setFailed(true);
      })
      .catch(() => !dead && setFailed(true));
    return () => {
      dead = true;
    };
  }, []);

  useEffect(() => {
    if (!live || hover) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") setShowSim((s) => !s);
    }, 8_000);
    return () => window.clearInterval(id);
  }, [live, hover]);

  const sim = useMemo(() => buildTicket(simulationQuote()), []);
  const ticket = useMemo(() => (live && !showSim ? buildTicket(live) : sim), [live, showSim, sim]);

  return (
    <div onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} data-testid="hero-ticket">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="seg" role="group" aria-label="Which ticket">
          <button type="button" aria-pressed={Boolean(live) && !showSim} disabled={!live} onClick={() => setShowSim(false)}>
            {live ? "Live: NVDA, $1,000" : failed ? "Live read unavailable" : "Reading the chain…"}
          </button>
          <button type="button" aria-pressed={!live || showSim} onClick={() => setShowSim(true)}>
            Order example (simulation)
          </button>
        </div>
        <Link href={live && !showSim ? "/ticket?t=NVDA&usd=1000" : "/ticket?sim=1"} className="link text-[13px]">
          Open this ticket
        </Link>
      </div>
      <TicketView t={ticket} compact printKey={`${ticket.kind}-${ticket.block ?? 0}`} />
    </div>
  );
}
