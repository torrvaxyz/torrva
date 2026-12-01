/* Display formatting for tickets. Prices keep 2 decimals (4 under $1); token amounts keep 4 significant decimals. */

export function money(n: number | null | undefined, opts: { sign?: boolean } = {}): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const d = abs > 0 && abs < 1 ? 4 : 2;
  const s = `$${abs.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
  if (n < 0 && abs >= 10 ** -d / 2) return `−${s}`;
  return opts.sign && n > 0 ? `+${s}` : s;
}

export function pct(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  if (Math.abs(n) < 10 ** -digits / 2) return `${(0).toFixed(digits)}%`;
  const s = `${Math.abs(n).toFixed(digits)}%`;
  return n < 0 ? `−${s}` : `+${s}`;
}

export function tokens(n: number, symbol: string): string {
  if (!Number.isFinite(n)) return "—";
  const d = n >= 1000 ? 2 : n >= 1 ? 4 : 6;
  return `${n.toLocaleString("en-US", { minimumFractionDigits: Math.min(2, d), maximumFractionDigits: d })} ${symbol}`;
}

export function usdSize(n: number): string {
  return n >= 1000 ? `$${(n / 1000).toLocaleString("en-US", { maximumFractionDigits: 2 })}k` : `$${n.toLocaleString("en-US")}`;
}

export function clock(unix: number): string {
  return `${new Date(unix * 1000).toLocaleString("en-US", { timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })} UTC`;
}

/** Words for a gap: below / above the reference. */
export function gapWords(gapPct: number | null): string {
  if (gapPct === null) return "no reference";
  if (Math.abs(gapPct) < 0.005) return "at the reference";
  return gapPct < 0 ? "below the reference" : "above the reference";
}
