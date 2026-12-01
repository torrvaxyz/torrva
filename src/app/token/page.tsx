import type { Metadata } from "next";
import { PageHead } from "@/components/site/PageHead";
import { Frame } from "@/components/site/Frame";
import { CaBox } from "@/components/site/CaCopy";
import { BRAND, CHAIN, TOKEN, buyUrl, chartUrl } from "@/config/brand";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/token",
  title: `${BRAND.symbol} · ${BRAND.name}`,
  description: `${BRAND.symbol} is the community token of ${BRAND.name} on ${CHAIN.name}. Every quote ticket works without it; token features are a Concept.`,
});

export default function TokenPage() {
  const chart = chartUrl(BRAND.ca);
  return (
    <>
      <PageHead tag="Token" title={`${BRAND.symbol}, the community token.`} lead={`Token name ${BRAND.tokenName}, ticker ${BRAND.symbol}, on ${CHAIN.name} (gas ETH). Launchpad: ${TOKEN.isLive ? "Pons" : "TBA"}.`} />
      <section className="wrap">
        <Frame className="mx-auto grid max-w-[900px] gap-6 px-6 py-10 sm:px-10" mid={false}>
          <div className="grid gap-4">
            <div className="flex items-center gap-4">
              <img src="/brand/mark-tile.webp?v=8702db7d" alt={`${BRAND.symbol} token logo`} width={56} height={56} className="rounded-xl" data-testid="token-logo" />
              <div>
                <p className="m-0 font-medium">{BRAND.tokenName}</p>
                <p className="muted m-0 text-[14px]">{BRAND.symbol}</p>
              </div>
            </div>
            <span className="lbl">Contract address</span>
            <CaBox testid="token-ca" />
            <p className="muted m-0 text-[14px]">
              {TOKEN.isLive ? "This is the only address of the token. Anything else using the name is not it." : "Not published yet. Until it is, any address claiming to be the token is not it."}{" "}
              {BRAND.name} never sends direct messages first.
            </p>
            <div className="flex flex-wrap gap-3">
              <a className="btn btn-lime" href={buyUrl()} target="_blank" rel="noreferrer">
                {TOKEN.isLive ? "Open on the launchpad" : "At launch"}
              </a>
              {chart ? (
                <a className="btn btn-pale" href={chart} target="_blank" rel="noreferrer">
                  Chart on DEXTools
                </a>
              ) : null}
            </div>
          </div>
          <div className="panel-2 p-6" id="features">
            <p className="m-0 flex items-center gap-3">
              <span className="h3">Token features</span> <span className="badge warn">Concept</span>
            </p>
            <ul className="muted mt-4 grid gap-1 pl-5 text-[14px]">
              <li>Saved watch tickets that re-quote a size when the pool or the reference moves.</li>
              <li>More quotes per minute through the API for scripts.</li>
              <li>Quotes across more venues (Uniswap v4 pools and other DEXes) in one ticket.</li>
            </ul>
            <p className="muted m-0 mt-4 text-[14px]">
              None of these is built. Tickets, the ladder, the markets board, stamping and the API at its normal limit work without {BRAND.symbol}. {BRAND.symbol} is a
              community token; nothing here is a promise of price, returns or any payout, and nothing here is advice.
            </p>
          </div>
        </Frame>
      </section>
    </>
  );
}
