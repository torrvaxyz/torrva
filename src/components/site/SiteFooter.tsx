import Link from "next/link";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { NAV } from "@/config/nav";
import { BlockChip } from "@/components/site/BlockChip";
import { CaBox } from "@/components/site/CaCopy";
import { GithubIcon, XIcon } from "@/components/site/Icons";
import { MarkGlyph, Wordmark } from "@/components/site/Mark";

/* Footer band (reference: logo left, mark centre, social right, small links row). X and GitHub appear only once they exist. */
export function SiteFooter() {
  return (
    <footer className="foot mt-24" data-testid="site-footer">
      <div className="wrap py-12">
        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-3">
          <div className="min-w-0">
            <Wordmark size={20} />
            <p className="muted mt-3 max-w-sm text-[13.5px]">{BRAND.tagline} Quotes are read on chain; Torrva never swaps for you.</p>
          </div>
          <div className="hidden justify-center md:flex">
            <MarkGlyph size={30} />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3 md:justify-end">
            {BRAND.hasX ? (
              <a href={BRAND.x} target="_blank" rel="noreferrer" aria-label="X" className="tv-iconbtn">
                <XIcon size={15} />
              </a>
            ) : null}
            {hasGithub ? (
              <a href={BRAND.github} target="_blank" rel="noreferrer" aria-label="Source on GitHub" className="tv-iconbtn">
                <GithubIcon size={15} />
              </a>
            ) : null}
            <BlockChip />
          </div>
        </div>
        <div className="mt-8 max-w-xl">
          <CaBox testid="footer-ca" />
        </div>
        <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[#c7cdcc]">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="hover:text-white">
              {n.label}
            </Link>
          ))}
          <Link href="/api-docs" className="hover:text-white">
            API
          </Link>
          <a href="/api/proof" className="hover:text-white" data-testid="footer-proof">
            /api/proof
          </a>
          <a href="/api/health" className="hover:text-white">
            /api/health
          </a>
          <a href="/llms.txt" className="hover:text-white">
            llms.txt
          </a>
          <a href={CHAIN.explorer} target="_blank" rel="noreferrer" className="hover:text-white">
            Explorer
          </a>
        </div>
        <p className="faint mt-8 text-[12px] leading-relaxed">
          Not financial advice. Quotes, gaps and fees are estimates read at one block; the pool can move before you swap, and simulated tickets are sample data,
          not market results. Stock tokens are tokens on {CHAIN.name}, not the shares themselves. Torrva is not affiliated with Robinhood, Chainlink or Uniswap; their
          names identify the contracts read.
        </p>
      </div>
    </footer>
  );
}
