// Builds the token logo tiles shown next to every stock token, USDG and ETH on the site. Run by hand, results are committed; the
// site never loads a logo from a third-party host at runtime.
//   node scripts/fetch-token-logos.mjs [--refs <url of /api/markets?board=1>]
//
// Identity first, logo second. A ticker alone does not identify an asset, so every stock token is checked before its logo is used:
//   1. the token is an official stock token (scripts/resolve-markets.mjs already proved that on chain: proxy code hash, beacon slot,
//      supply, vetted list) and its name gives the company ("NVIDIA • Robinhood Token");
//   2. a public quote for the same ticker (Nasdaq, stocks or ETF) must name the same company (shared word with the label), and
//   3. its last price must sit near the token's own Chainlink reference (from --refs, default the local server on 7140). A large
//      price gap is printed as a warning and recorded in the manifest (for example a pending stock split), never hidden.
// Sources: stocks and ETFs from images.financialmodelingprep.com/symbol/<T>.png; assets.parqet.com (SVG, its black backing rect
// removed) only for the symbols listed in PREFER_PARQET; the company's own site icon where FAVICON_DOMAIN says so; USDG (Global
// Dollar) and ETH from CoinGecko. A symbol with no logo is listed in TOKEN_LOGOS_MISSING and drawn with a neutral glyph.
// Each mark is trimmed, measured (mean luminance of the opaque pixels, share of opaque pixels) and baked into a 96 x 96 tile:
// a mark that already fills a square keeps its own background; a dark mark sits on a light plate, a light or coloured mark on a dark
// plate, at 64 % of the tile, so every logo fills its circle by the same amount and none disappears on the dark site.
// Writes public/tokens/<symbol-lowercase>.webp and src/config/token-logos.generated.ts. Logos are trademarks of their owners and
// are shown only to identify the asset.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
const sharp = require("sharp");
const argRefs = process.argv.indexOf("--refs");
const REFS_URL = argRefs > 0 ? process.argv[argRefs + 1] : "http://127.0.0.1:7140/api/markets?board=1";
const SIZE = 96;
const FILL = 0.64;
const LIGHT_PLATE = { r: 244, g: 245, b: 242 };
const DARK_PLATE = { r: 26, g: 29, b: 30 };
const UA = { "user-agent": "Mozilla/5.0 (token-logo-builder)", accept: "*/*" };

const src = readFileSync(path.join(ROOT, "src/config/markets.generated.ts"), "utf8");
const markets = [...src.matchAll(/"id": "(\w+)",\s*"label": "([^"]+)",\s*"token": "(0x\w+)",\s*"decimals": \d+,\s*"name": "([^"]+)"/g)].map((m) => ({
  id: m[1],
  label: m[2],
  name: m[4],
}));
if (markets.length === 0) throw new Error("no markets found in src/config/markets.generated.ts");

// Quote tokens, CoinGecko ids checked by hand: "global-dollar" is Global Dollar (USDG, Paxos), "ethereum" is ETH.
const QUOTES = [
  { id: "USDG", label: "Global Dollar", coingecko: "global-dollar" },
  { id: "ETH", label: "Ether", coingecko: "ethereum" },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, { headers: UA }).catch(() => null);
    if (res?.ok) return res;
    if (res && res.status !== 429 && res.status < 500) return null;
    await sleep(4000 * (i + 1));
  }
  return null;
}
const words = (s) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["inc", "the", "corp", "class", "common", "stock", "trust", "group", "holding", "company"].includes(w)));

async function nasdaq(t) {
  for (const c of ["stocks", "etf"]) {
    const res = await get(`https://api.nasdaq.com/api/quote/${t}/info?assetclass=${c}`, 2);
    const j = res ? await res.json().catch(() => null) : null;
    if (j?.data) return { name: j.data.companyName, price: Number(String(j.data.primaryData?.lastSalePrice ?? "").replace(/[$,]/g, "")) || null };
  }
  return null;
}

async function references() {
  const res = await get(REFS_URL, 1);
  const j = res ? await res.json().catch(() => null) : null;
  const out = {};
  for (const r of j?.board?.rows ?? []) {
    if (r.lens?.ref?.ok) out[r.id] = Number(BigInt(r.lens.referenceE18) / 10n ** 12n) / 1e6;
  }
  return out;
}

async function fmp(t) {
  const res = await get(`https://images.financialmodelingprep.com/symbol/${t}.png`);
  return res ? Buffer.from(await res.arrayBuffer()) : null;
}
async function parqet(t) {
  const res = await get(`https://assets.parqet.com/logos/symbol/${t}`);
  if (!res) return null;
  let svg = await res.text();
  if (!svg.includes("<svg")) return null;
  // parqet draws a light mark over a full black rect; drop the rect so the mark is transparent.
  svg = svg.replace(/<rect[^>]*fill="(#000|#000000|black)"[^>]*\/>/i, "");
  return sharp(Buffer.from(svg), { density: 600 }).resize(256, 256, { fit: "inside" }).png().toBuffer();
}

async function measure(buf) {
  const trimmed = await sharp(buf).ensureAlpha().trim({ threshold: 10 }).png().toBuffer().catch(() => sharp(buf).ensureAlpha().png().toBuffer());
  const { data, info } = await sharp(trimmed).raw().toBuffer({ resolveWithObject: true });
  let opaque = 0;
  let lum = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 128) {
      opaque++;
      lum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    }
  }
  const px = info.width * info.height;
  // Four corner pixels: when all are opaque and the same colour, the file carries its own background (a card or a box). The true
  // corners are read first; then 6 % in from each corner, so a box with rounded corners still counts.
  const at = (x, y) => { const i = (y * info.width + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; };
  const agree = (cs) => cs.every((c) => c[3] > 200 && Math.abs(c[0] - cs[0][0]) + Math.abs(c[1] - cs[0][1]) + Math.abs(c[2] - cs[0][2]) < 48);
  const cornersAt = (ix, iy) => [at(ix, iy), at(info.width - 1 - ix, iy), at(ix, info.height - 1 - iy), at(info.width - 1 - ix, info.height - 1 - iy)];
  const sets = [cornersAt(0, 0), cornersAt(Math.max(1, Math.round(info.width * 0.06)), Math.max(1, Math.round(info.height * 0.06)))];
  const hit = sets.find(agree);
  const background = hit ? { r: hit[0][0], g: hit[0][1], b: hit[0][2] } : null;
  return { trimmed, width: info.width, height: info.height, opaqueShare: opaque / px, luminance: opaque ? lum / opaque : 0, background };
}

async function tile(buf, force) {
  const m = await measure(buf);
  const square = m.background && Math.abs(m.width - m.height) / Math.max(m.width, m.height) < 0.08;
  let plate;
  let out;
  let color;
  if (square && !force) {
    // A square tile with its own background (a round logo on a square card): use it as is, the site clips it to a circle.
    plate = "own";
    out = await sharp(m.trimmed).resize(SIZE, SIZE, { fit: "cover" }).webp({ quality: 92 }).toBuffer();
  } else {
    if (m.background && !force) {
      // A wide box with its own background (wordmark on a card): extend that background into the whole plate.
      plate = "own";
      color = m.background;
    } else {
      plate = force === "light" || (force !== "dark" && m.luminance < 90) ? "light" : "dark";
      color = plate === "light" ? LIGHT_PLATE : DARK_PLATE;
    }
    const inner = Math.round(SIZE * FILL);
    const mark = await sharp(m.trimmed).resize(inner, inner, { fit: "inside" }).png().toBuffer();
    out = await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: { ...color, alpha: 1 } } })
      .composite([{ input: mark, gravity: "centre" }])
      .webp({ quality: 92 })
      .toBuffer();
  }
  return { out, plate, luminance: Math.round(m.luminance), opaqueShare: Math.round(m.opaqueShare * 100) / 100 };
}

// Per-symbol source overrides after looking at every tile on the site's dark panel at 22 and 40 px.
// AAPL: FMP's file bakes an opaque white card; AMZN and SPY: dark wordmarks that turn to mush when small (see the notes in README).
// parqet is used only for these three and never as an automatic fallback: it keys by ticker alone and answers SPCX with another
// company's mark (checked 1 Dec 2026).
const PREFER_PARQET = new Set(["AAPL", "AMZN", "SPY"]);
// SPCX: FMP's file is a tiny SPACEX wordmark in a dark box that cannot be read at 22 px; the company's own X mark from spacex.com is used.
const FAVICON_DOMAIN = { SPCX: "spacex.com" };
// USO: the fund's USCF mark is drawn for white paper (grey letters, a black drop), so it gets the light plate.
const FORCE_PLATE = { USO: "light" };

const refs = await references();
const tilesDir = path.join(ROOT, "public/tokens");
mkdirSync(tilesDir, { recursive: true });
const manifest = {};
const missing = [];

for (const m of markets) {
  const q = await nasdaq(m.id);
  const ref = refs[m.id] ?? null;
  // A shared word, or the label is the quote name's initials (AMD = Advanced Micro Devices).
  const initials = q ? q.name.split(/[\s,]+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("") : "";
  const shared = q ? [...words(m.label)].some((w) => words(q.name).has(w)) || (m.label.length >= 2 && initials.startsWith(m.label.toUpperCase())) : false;
  const gapPct = q?.price && ref ? Math.round((q.price / ref - 1) * 10000) / 100 : null;
  const identity = { quoteName: q?.name ?? null, nameMatches: shared, quotePrice: q?.price ?? null, chainlinkReference: ref, priceGapPct: gapPct };
  if (!shared) {
    console.log(`${m.id}: public quote name "${q?.name}" does not match "${m.label}", no logo used`);
    missing.push(m.id);
    continue;
  }
  if (gapPct !== null && Math.abs(gapPct) > 3) console.log(`${m.id}: WARNING price gap ${gapPct}% between ${q.price} and the Chainlink reference ${ref} (company name matches)`);
  let buf = null;
  let source = null;
  if (FAVICON_DOMAIN[m.id]) {
    const res = await get(`https://www.google.com/s2/favicons?domain=${FAVICON_DOMAIN[m.id]}&sz=256`);
    buf = res ? Buffer.from(await res.arrayBuffer()) : null;
    source = buf ? `favicon:${FAVICON_DOMAIN[m.id]}` : null;
  }
  if (!buf && PREFER_PARQET.has(m.id)) {
    buf = await parqet(m.id);
    source = buf ? "parqet" : null;
  }
  if (!buf) {
    buf = await fmp(m.id);
    source = buf ? "financialmodelingprep" : null;
  }
  if (!buf) {
    console.log(`${m.id}: no logo found`);
    missing.push(m.id);
    continue;
  }
  const t = await tile(buf, FORCE_PLATE[m.id] ?? (source === "parqet" ? "dark" : undefined));
  writeFileSync(path.join(tilesDir, `${m.id.toLowerCase()}.webp`), t.out);
  manifest[m.id] = { file: `/tokens/${m.id.toLowerCase()}.webp`, v: createHash("sha1").update(t.out).digest("hex").slice(0, 8), source, plate: t.plate, luminance: t.luminance, opaqueShare: t.opaqueShare, identity };
  console.log(`${m.id}: ${source}, plate ${t.plate}, luminance ${t.luminance}, opaque ${t.opaqueShare}${gapPct !== null ? `, price gap ${gapPct}%` : ""}`);
}

const cg = await get(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${QUOTES.map((q) => q.coingecko).join(",")}`, 6);
const cgRows = cg ? await cg.json() : [];
for (const q of QUOTES) {
  const row = cgRows.find((r) => r.id === q.coingecko);
  const res = row?.image ? await get(row.image) : null;
  if (!res) {
    console.log(`${q.id}: no CoinGecko image`);
    missing.push(q.id);
    continue;
  }
  const t = await tile(Buffer.from(await res.arrayBuffer()));
  writeFileSync(path.join(tilesDir, `${q.id.toLowerCase()}.webp`), t.out);
  manifest[q.id] = { file: `/tokens/${q.id.toLowerCase()}.webp`, v: createHash("sha1").update(t.out).digest("hex").slice(0, 8), source: "coingecko", plate: t.plate, luminance: t.luminance, opaqueShare: t.opaqueShare, identity: { coingeckoId: q.coingecko, name: row.name, symbol: row.symbol } };
  console.log(`${q.id}: coingecko ${row.name}, plate ${t.plate}, luminance ${t.luminance}`);
}

const ts = `// Generated by scripts/fetch-token-logos.mjs on ${new Date().toISOString().slice(0, 10)}. Do not edit by hand.
// Logo tiles for the stock tokens and quote tokens, committed under public/tokens. Logos are trademarks of their owners, shown only to
// identify the asset. A symbol missing here is drawn with a neutral glyph (TokenLogo).
export type TokenLogoEntry = { file: string; v: string; source: string; plate: "own" | "light" | "dark" };
export const TOKEN_LOGOS: Record<string, TokenLogoEntry> = ${JSON.stringify(
  Object.fromEntries(Object.entries(manifest).map(([k, e]) => [k, { file: e.file, v: e.v, source: e.source, plate: e.plate }])),
  null,
  2,
)};
export const TOKEN_LOGOS_MISSING: string[] = ${JSON.stringify(missing)};
`;
writeFileSync(path.join(ROOT, "src/config/token-logos.generated.ts"), ts);
writeFileSync(path.join(ROOT, "public/tokens/manifest.json"), JSON.stringify({ generated: new Date().toISOString(), logos: manifest, missing }, null, 2) + "\n");
console.log(`${Object.keys(manifest).length} logos, missing: ${missing.join(", ") || "none"}`);
