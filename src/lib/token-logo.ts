import { TOKEN_LOGOS } from "@/config/token-logos.generated";

/** Committed logo file for a symbol (stock token, USDG, ETH/WETH), with its content hash as ?v=, or null for the neutral glyph. */
export function tokenLogoSrc(symbol: string | null | undefined): string | null {
  if (!symbol) return null;
  const key = symbol.toUpperCase() === "WETH" ? "ETH" : symbol.toUpperCase();
  const e = TOKEN_LOGOS[key];
  return e ? `${e.file}?v=${e.v}` : null;
}
