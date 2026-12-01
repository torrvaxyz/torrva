import { BRAND, CHAIN, TOKEN, hasGithub } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAMES, lensLive, logLive } from "@/config/contracts";
import { MARKETS, MARKETS_RESOLVED_AT } from "@/config/markets.generated";
import { allowPublic, tooMany } from "@/lib/guard";
import { headBlock, rpcBatch } from "@/lib/server/chainread";
import { ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";
import { logView } from "@/lib/server/ticketlog";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * GET /api/proof — what anyone can check about this deployment in one request: chain id answered by the RPC, latest block, both
 * contract addresses with whether code is there, event counts from the ticket log's own logs, how the lens runs (deployed or by
 * state override), the markets list block, the token address, the build's commit and the source repository. Linked from
 * llms.txt and the footer.
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "proof", 20, 600))) return tooMany();
  let chainId: number | null = null;
  let latest: number | null = null;
  let lensCode: boolean | null = null;
  let logCode: boolean | null = null;
  try {
    latest = await headBlock();
    const zero = "0x0000000000000000000000000000000000000000";
    const r = await rpcBatch<string>([
      { method: "eth_chainId", params: [] },
      { method: "eth_getCode", params: [lensLive() ? CONTRACTS.lens : zero, "latest"] },
      { method: "eth_getCode", params: [logLive() ? CONTRACTS.log : zero, "latest"] },
    ]);
    chainId = typeof r[0] === "string" ? Number(BigInt(r[0])) : null;
    lensCode = lensLive() ? typeof r[1] === "string" && r[1].length > 2 : null;
    logCode = logLive() ? typeof r[2] === "string" && r[2].length > 2 : null;
  } catch {
    // reported as null below
  }
  let events: Record<string, number> | null = null;
  let scanned: unknown = null;
  try {
    const v = await logView();
    events = v.deployed ? v.counts : null;
    scanned = v.scanned;
  } catch {
    // left null
  }
  const entry = (live: boolean, address: string, extra: Record<string, unknown>) =>
    live ? { address, hasCode: extra.hasCode, explorer: `${CHAIN.explorer}/address/${address}`, ...extra } : { address: null, status: "not deployed yet", ...extra };
  return ok(
    {
      site: BRAND.url,
      chain: { name: CHAIN.name, expectedChainId: CHAIN.id, chainIdFromRpc: chainId, latestBlock: latest, explorer: CHAIN.explorer },
      contracts: {
        [CONTRACT_NAMES.lens]: entry(lensLive(), CONTRACTS.lens, { hasCode: lensCode, deployBlock: CONTRACTS.lensBlock || null, deployTx: CONTRACTS.lensTx || null, howTheSiteRunsIt: lensLive() ? "eth_call to the deployed address" : "eth_call with its compiled runtime code placed at a throwaway address (state override)" }),
        [CONTRACT_NAMES.log]: entry(logLive(), CONTRACTS.log, { hasCode: logCode, deployBlock: CONTRACTS.block || null, deployTx: CONTRACTS.logTx || null, eventsExplorer: logLive() ? `${CHAIN.explorer}/address/${CONTRACTS.log}?tab=logs` : null }),
      },
      events,
      logScan: scanned,
      markets: { count: MARKETS.length, resolvedAtBlock: MARKETS_RESOLVED_AT, list: "/api/markets" },
      token: { symbol: BRAND.symbol, address: TOKEN.isLive ? BRAND.ca : null, status: TOKEN.isLive ? "live" : "TBA" },
      source: { repository: hasGithub ? BRAND.github : null },
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_COMMIT ?? null,
      readAt: Date.now(),
    },
    10,
  );
}
