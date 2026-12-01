import { tokenLogoSrc } from "@/lib/token-logo";

/*
 * Logo tile for a stock token, USDG or ETH: the committed file from public/tokens (built by scripts/fetch-token-logos.mjs), never
 * a third-party URL. Plain <img>, not next/image, so small sizes never render blank. A symbol without a logo (or the simulation's
 * sample token) gets a neutral glyph: a plain ring, no letters, so nothing pretends to be a brand. Logos are trademarks of their
 * owners, shown only to identify the asset.
 */
export function TokenLogo({ symbol, size = 22, className = "" }: { symbol: string | null | undefined; size?: number; className?: string }) {
  const src = tokenLogoSrc(symbol);
  if (!src) {
    return (
      <span className={`tlogo tlogo-none ${className}`} style={{ width: size, height: size }} aria-hidden="true" data-testid="token-logo-none">
        <svg viewBox="0 0 24 24" width={Math.round(size * 0.56)} height={Math.round(size * 0.56)} fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </span>
    );
  }
  return <img src={src} alt="" width={size} height={size} className={`tlogo ${className}`} style={{ width: size, height: size }} loading="lazy" decoding="async" aria-hidden="true" data-testid="token-logo" data-symbol={symbol ?? ""} />;
}

/** A stock token and its quote token as an overlapping pair (pool rows). */
export function PairLogos({ base, quote = "USDG", size = 20 }: { base: string | null | undefined; quote?: string; size?: number }) {
  return (
    <span className="tpair" aria-hidden="true" style={{ width: Math.round(size * 1.6), height: size }}>
      <TokenLogo symbol={base} size={size} />
      <TokenLogo symbol={quote} size={size} className="tpair-q" />
    </span>
  );
}
