import Link from "next/link";
import { CHAIN } from "@/config/brand";
import { CONTRACTS, lensLive, logLive } from "@/config/contracts";
import { ETH_USD_FEED, NODE_INTERFACE, ROUTER_OVERHEAD_GAS, UNISWAP_V3_FACTORY, USDG, USDG_USD_FEED } from "@/config/dex";
import { MARKETS, MARKETS_RESOLVED_AT } from "@/config/markets.generated";
import { Frame } from "@/components/site/Frame";
import { PageHead } from "@/components/site/PageHead";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/method",
  title: "Method · Torrva",
  description: "How a Torrva quote ticket is computed: which contracts are read, the formulas for the price you pay and the gap, how the reference time is labelled, and what is not covered.",
});

const A = ({ a }: { a: string }) => (
  <a className="link num break-all" href={`${CHAIN.explorer}/address/${a}`} target="_blank" rel="noreferrer">
    {a}
  </a>
);

export default function MethodPage() {
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Method", path: "/method" }])} />
      <PageHead tag="Method" title="Every number on a ticket, and where it comes from" lead="One block, read once. Nothing on a ticket is typed by hand, and the parts that are estimates say so." />
      <section className="wrap grid gap-10">
        <Frame className="grid gap-6 px-6 py-10 sm:px-12" mid={false}>
          <h2 className="h3">1. Which tokens</h2>
          <p className="muted m-0">
            A stock token is never identified by its ticker: dozens of tokens on {CHAIN.name} copy tickers. Torrva lists a token only when, on chain, its code is the
            official Robinhood beacon proxy, its ERC-1967 beacon slot points at the official beacon, its supply is above zero, its symbol matches exactly, and it is in
            the vetted list of beacon-upgrade emitters. It also needs a Chainlink feed for the same stock and at least one Uniswap v3 pool against USDG (<A a={USDG} />)
            that holds USDG. {MARKETS.length} tokens passed at block {MARKETS_RESOLVED_AT.toLocaleString("en-US")} (<a className="link" href="/api/markets">/api/markets</a>).
          </p>
          <h2 className="h3">2. The quote</h2>
          <p className="muted m-0">
            TorrvaQuoteLens takes a pool, the token you pay with, up to eight sizes and the feed. It first checks that the Uniswap v3 factory (<A a={UNISWAP_V3_FACTORY} />)
            reports this pool for its own tokens and fee. For each size it calls the pool&apos;s swap; when the pool asks to be paid, the lens answers by reverting with the
            amounts, which ends the swap and undoes every transfer. So the amount out is the pool&apos;s own arithmetic at that block, including its fee and the price
            impact of your size, and nothing is ever moved.{" "}
            {lensLive() ? (
              <>
                The site calls the deployed TorrvaQuoteLens at <A a={CONTRACTS.lens} />
                {logLive() ? (
                  <>
                    {" "}
                    and stamps tickets into TorrvaTicketLog at <A a={CONTRACTS.log} />
                  </>
                ) : null}
                . Anyone can check both against this source with <code>npm run verify-deployment</code>.
              </>
            ) : (
              "While the lens is not deployed, the site places its compiled code at a throwaway address for each eth_call (a state override); the answer is the same."
            )}
          </p>
          <h2 className="h3">3. The formulas</h2>
          <div className="code">
            {`price per token, pool only   = amount paid ÷ tokens received
network fee (USD)            = (swap gas measured by the lens + ${ROUTER_OVERHEAD_GAS.toLocaleString("en-US")} router allowance + L1 data part)
                               × gas price × ETH / USD
price per token you pay      = (amount paid + network fee) ÷ tokens received
gap (%)                      = (price you pay − reference) ÷ reference
gap (USD)                    = amount paid + network fee − tokens received × reference
price on screen              = the pool's mid price from slot0 (what a price board shows)`}
          </div>
          <p className="muted m-0">
            The lens computes price, reference and gap in fixed point; your browser recomputes them from the raw amounts with the same rounding and shows &quot;Math
            matches the lens&quot; only when every value is equal to the last unit. 1 USDG is counted as $1; the USDG / USD feed (<A a={USDG_USD_FEED} />) is shown next to
            every ticket. ETH / USD: <A a={ETH_USD_FEED} />. The L1 data part comes from the chain&apos;s NodeInterface (<A a={NODE_INTERFACE} />) for a 356-byte swap call. The
            router allowance is a fixed estimate; the gas your wallet estimates for the real swap is what you pay.
          </p>
          <h2 className="h3">4. The reference time</h2>
          <p className="muted m-0">
            Most stock feeds on {CHAIN.name} are tagged 24/5: they publish from Sunday 20:00 to Friday 20:00 New York time. Inside that window a round up to an hour old is
            shown as <span className="lime">Live round</span>, an older one as Older round (the feed publishes on a price move or a heartbeat). Outside the window the
            ticket says Last close: the price is the last one of the session, not a live one. Where Chainlink also runs a 24/7 feed for the stock, it is shown as a second
            line. Exchange holidays are not detected; the round&apos;s age tells you.
          </p>
          <h2 className="h3">5. What is not covered</h2>
          <ul className="muted m-0 grid gap-2 pl-5">
            <li>Uniswap v4 pools, other DEXes and routers that split an order: not quoted in this version, so a better price elsewhere is possible.</li>
            <li>Selling a stock token (the lens can, the page quotes buys only).</li>
            <li>Swapping from the site: Concept. Torrva compares; you swap where you choose.</li>
            <li>The pool can move between the ticket and your swap. A ticket is a reading at one block, not a promise.</li>
          </ul>
          <p className="m-0">
            <Link className="link" href="/ticket?sim=1">
              The order&apos;s example as a labelled simulation
            </Link>{" "}
            · <a className="link" href="/api/proof">/api/proof</a> · <Link className="link" href="/api-docs">API</Link>
          </p>
        </Frame>
      </section>
    </>
  );
}
