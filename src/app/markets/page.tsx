import { CHAIN } from "@/config/brand";
import { MARKETS, MARKETS_RESOLVED_AT } from "@/config/markets.generated";
import { PageHead } from "@/components/site/PageHead";
import { Board } from "@/components/markets/Board";
import { JsonLd } from "@/components/JsonLd";
import { breadcrumbLd, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/markets",
  title: "Markets board · Torrva",
  description: `Every stock token on ${CHAIN.name} that Torrva can quote: the Chainlink reference, the pool's screen price and what a $1,000 buy really pays, all read at one block.`,
});

export default function MarketsPage() {
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Markets", path: "/markets" }])} />
      <PageHead
        tag={`${MARKETS.length} stock tokens`}
        title={
          <>
            Screen price vs <span className="grad">what $1,000 pays.</span>
          </>
        }
        lead={`Each row is an official Robinhood stock token proven on chain (proxy code, beacon, supply, symbol) with a Chainlink feed and a Uniswap v3 pool against USDG. List resolved at block ${MARKETS_RESOLVED_AT.toLocaleString("en-US")}; every number below is read live.`}
      />
      <section className="wrap">
        <Board />
      </section>
    </>
  );
}
