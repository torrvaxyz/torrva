import { BRAND } from "@/config/brand";
import { Frame } from "@/components/site/Frame";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/api-docs",
  title: "API · Torrva",
  description: "Public read endpoints of Torrva: quote tickets, the markets list and board, the dry run of a stamp, the ticket log, proof of deployment and health.",
});

const ROUTES = [
  { m: "GET", p: "/api/quote?t=NVDA&usd=1000", d: "Raw reads for one ticket at one block: the 24/5 (and 24/7) Chainlink rounds, ETH/USD, USDG/USD, gas price, the L1 part, and TorrvaQuoteLens.quoteLadder for every Uniswap v3 USDG pool of the token. Sizes: your amount first, then $100 / $1k / $10k. 20 per minute per network; cached 12 s." },
  { m: "GET", p: "/api/markets", d: "The stock tokens Torrva quotes, with token, feeds and pools. ?board=1 adds a $1,000 quote per token from the pool returning the most tokens (cached 60 s)." },
  { m: "GET", p: "/api/dryrun?t=NVDA&usd=1000", d: "What stamp() would send (calldata) and what TorrvaTicketLog answers now (checkStamp reason bits, stamp() return value), from a placeholder sender. Nothing is sent." },
  { m: "GET", p: "/api/log", d: "Every ticket stamped on TorrvaTicketLog (whole history from its events, unread block ranges reported), with reference rounds and attached swaps." },
  { m: "GET", p: "/api/proof", d: "Chain id from the RPC, head block, contract addresses with code checks, event counts, markets block, commit and source repository." },
  { m: "GET", p: "/api/health", d: "Chain id and commit, short form of /api/proof." },
  { m: "GET", p: "/api/chain", d: "Head block, gas price, Chainlink ETH/USD (used by the live chips)." },
  { m: "POST", p: "/api/rpc", d: "Read-only JSON-RPC relay for the site's own calls (allowlisted methods and targets, gas cap, budget per network). Never forwards a signed transaction." },
];

export default function ApiDocs() {
  return (
    <>
      <PageHead tag="API" title="Read endpoints" lead={`Everything a ticket shows can be fetched as JSON. Big numbers are decimal strings. Base URL ${BRAND.url}.`} />
      <section className="wrap">
        <Frame className="grid gap-0 px-0 py-2" mid={false}>
          {ROUTES.map((r) => (
            <div key={r.p} className="grid gap-2 border-b border-[var(--line)] px-6 py-5 last:border-b-0 sm:grid-cols-[minmax(0,360px)_minmax(0,1fr)] sm:px-10">
              <span className="num break-all text-[13px]">
                <span className="lime">{r.m}</span> {r.p}
              </span>
              <span className="muted text-[14px]">{r.d}</span>
            </div>
          ))}
        </Frame>
      </section>
    </>
  );
}
