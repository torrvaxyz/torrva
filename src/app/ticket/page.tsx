import { CHAIN } from "@/config/brand";
import { MARKETS } from "@/config/markets.generated";
import { PageHead } from "@/components/site/PageHead";
import { TicketCounter } from "@/components/ticket/TicketCounter";
import { JsonLd } from "@/components/JsonLd";
import { appLd, breadcrumbLd, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/ticket",
  title: "Quote ticket · Torrva",
  description: `Pick a stock token on ${CHAIN.name} and an amount. Torrva quotes the Uniswap v3 pool for that exact size, adds the network fee and shows the price you pay next to the Chainlink reference and its time.`,
});

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function TicketPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const t = one(sp.t).toUpperCase();
  const known = MARKETS.some((m) => m.id === t) ? t : "NVDA";
  const n = Number(one(sp.usd));
  const usd = n >= 1 && n <= 1_000_000 ? Math.round(n * 100) / 100 : 1000;
  return (
    <>
      <JsonLd data={[appLd, breadcrumbLd([{ name: "Quote ticket", path: "/ticket" }])]} />
      <PageHead
        tag="Ticket counter"
        title={
          <>
            Your size. <span className="grad">Your price.</span>
          </>
        }
        lead={`The ticket below is read live from ${CHAIN.name} when the page opens: NVDA for $1,000, no wallet. Change the token or the amount, or open the order's example as a labelled simulation.`}
      />
      <section className="wrap">
        <TicketCounter initial={{ t: known, usd, sim: one(sp.sim) === "1" }} />
      </section>
    </>
  );
}
