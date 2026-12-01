// Builds src/config/markets.generated.ts: the stock tokens Torrva can quote. A row is written only when every check passes ON CHAIN:
//  - the token is an official Robinhood stock token: proxy code hash + ERC-1967 beacon slot + minted supply + exact symbol, and it is
//    in src/data/stock-tokens.json (the vetted list of beacon-upgrade emitters; a ticker alone is never identity);
//  - a Chainlink feed for the same underlying exists on Robinhood Chain (directory: scripts/chainlink-feeds-robinhood.json, read
//    from Chainlink's reference data directory on 30 Nov 2026) and answers description(), decimals() = 8 and a positive round;
//  - at least one Uniswap v3 stock/USDG pool from the Uniswap v3 factory exists (getPool for each fee tier) and holds USDG.
// Usage: RPC_URL=http://127.0.0.1:7142 node scripts/resolve-markets.mjs
import fs from "node:fs";
import { createPublicClient, http, parseAbi, keccak256 } from "viem";

const RPC = process.env.RPC_URL || "https://rpc.mainnet.chain.robinhood.com";
const c = createPublicClient({ transport: http(RPC, { batch: { batchSize: 20 }, retryCount: 4, timeout: 30_000 }) });
const USDG = "0x5fc5360d0400a0fd4f2af552add042d716f1d168";
const FACTORY = "0x1f7d7550b1b028f7571e69a784071f0205fd2efa";
const PROXY_CODEHASH = "0x6c1fdd40002dcb440c7fff6a84171404d279ccb057803b65826f7546acd65630";
const BEACON = "0xe10b6f6b275de231345c20d14ab812db62151b00";
const BEACON_SLOT = "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50";
const FEES = [100, 500, 3000, 10000];
const erc = parseAbi([
  "function symbol() view returns (string)",
  "function name() view returns (string)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
]);
const feedAbi = parseAbi([
  "function description() view returns (string)",
  "function decimals() view returns (uint8)",
  "function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)",
]);
const fac = parseAbi(["function getPool(address,address,uint24) view returns (address)"]);
const poolAbi = parseAbi(["function liquidity() view returns (uint128)", "function token0() view returns (address)"]);

const list = JSON.parse(fs.readFileSync(new URL("../src/data/stock-tokens.json", import.meta.url))).tokens;
const dir = JSON.parse(fs.readFileSync(new URL("./chainlink-feeds-robinhood.json", import.meta.url)));
const head = await c.getBlockNumber();
const bySym = new Map();
for (const f of dir) {
  const ac = f.docs?.assetClass;
  if (!(ac === "Equity" || ac === "Equities")) continue;
  const sym = String(f.docs?.baseAsset || "").replace(/^RH/, "");
  if (!sym) continue;
  const mode = /24\/7/.test(f.name) ? "24/7" : "24/5";
  const e = bySym.get(sym) ?? {};
  e[mode] = f.proxyAddress.toLowerCase();
  bySym.set(sym, e);
}
const read = (address, abi, functionName, args) => c.readContract({ address, abi, functionName, args });
const rows = [];
for (const [sym, feeds] of bySym) {
  const t = list.find((x) => x.s === sym && x.proven);
  if (!t) {
    console.log("skip", sym, "not in the vetted stock-token list");
    continue;
  }
  const token = t.a.toLowerCase();
  const code = await c.getCode({ address: token });
  const ch = code ? keccak256(code) : null;
  const slot = await c.getStorageAt({ address: token, slot: BEACON_SLOT });
  const beacon = slot ? "0x" + slot.slice(-40) : null;
  const [symbol, name, supply, dec] = await Promise.all([read(token, erc, "symbol"), read(token, erc, "name"), read(token, erc, "totalSupply"), read(token, erc, "decimals")]);
  if (ch !== PROXY_CODEHASH || beacon !== BEACON || !(supply > 0n) || symbol !== sym) {
    console.log("skip", sym, "proof failed", ch, beacon, supply, symbol);
    continue;
  }
  const feedRows = [];
  for (const mode of ["24/5", "24/7"]) {
    const fa = feeds[mode];
    if (!fa) continue;
    try {
      const [d, fd, r] = await Promise.all([read(fa, feedAbi, "description"), read(fa, feedAbi, "decimals"), read(fa, feedAbi, "latestRoundData")]);
      if (fd !== 8 || !(r[1] > 0n)) {
        console.log("skip feed", sym, mode);
        continue;
      }
      feedRows.push({ mode, address: fa, description: d });
    } catch (e) {
      console.log("feed read failed", sym, mode, e.shortMessage);
    }
  }
  if (!feedRows.length) continue;
  const pools = [];
  for (const fee of FEES) {
    const p = (await read(FACTORY, fac, "getPool", [token, USDG, fee])).toLowerCase();
    if (/^0x0{40}$/.test(p)) continue;
    const [liq, usdg, tok, t0] = await Promise.all([read(p, poolAbi, "liquidity"), read(USDG, erc, "balanceOf", [p]), read(token, erc, "balanceOf", [p]), read(p, poolAbi, "token0")]);
    if (liq === 0n || usdg < 100n * 10n ** 6n) continue;
    pools.push({ address: p, fee, usdgHeldAtResolve: Number(usdg / 10n ** 6n), stockIsToken0: t0.toLowerCase() === token, tokensHeldAtResolve: Number(tok / 10n ** 14n) / 1e4 });
  }
  if (!pools.length) {
    console.log("skip", sym, "no Uniswap v3 USDG pool with USDG in it");
    continue;
  }
  pools.sort((a, b) => b.usdgHeldAtResolve - a.usdgHeldAtResolve);
  rows.push({ id: sym, label: t.n, token, decimals: Number(dec), name, feeds: feedRows, pools });
  console.log("ok", sym, feedRows.map((f) => f.mode).join("+"), pools.map((p) => `${p.fee}:$${p.usdgHeldAtResolve}`).join(" "));
}
rows.sort((a, b) => b.pools[0].usdgHeldAtResolve - a.pools[0].usdgHeldAtResolve);
const out = `// Generated by scripts/resolve-markets.mjs at Robinhood Chain block ${head} (${new Date().toISOString().slice(0, 10)}). Do not edit by hand.
// Every row passed its checks on chain at that block: official stock token (proxy code hash, beacon slot, supply > 0, exact symbol, vetted
// list), a Chainlink feed with 8 decimals and a positive round, and Uniswap v3 stock/USDG pools from the factory holding USDG. The USDG and
// token amounts held are a snapshot from that block, used only to order pools; every ticket reads the pools again.
export type FeedMode = "24/5" | "24/7";
export type MarketFeed = { mode: FeedMode; address: \`0x\${string}\`; description: string };
export type MarketPool = { address: \`0x\${string}\`; fee: number; usdgHeldAtResolve: number; stockIsToken0: boolean; tokensHeldAtResolve: number };
export type Market = { id: string; label: string; token: \`0x\${string}\`; decimals: number; name: string; feeds: MarketFeed[]; pools: MarketPool[] };
export const MARKETS_RESOLVED_AT = ${head};
export const MARKETS: Market[] = ${JSON.stringify(rows, null, 2)};
`;
fs.writeFileSync(new URL("../src/config/markets.generated.ts", import.meta.url), out);
console.log("wrote", rows.length, "markets");
