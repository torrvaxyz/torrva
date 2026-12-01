import { isAddress } from "@/config/brand";

/*
 * Torrva's own contracts on Robinhood Chain (chain 4663), deployed 1 Dec 2026 and checked byte for byte with
 * `npm run verify-deployment` (no constructor arguments).
 *   lens  TorrvaQuoteLens: one eth_call returns the Chainlink round, the pool state and, for up to 8 sizes, the amount out,
 *         the price per token, the gap to the reference and the measured swap gas. Stateless.
 *   log   TorrvaTicketLog: stamp() quotes the pool on chain and records the ticket with the reference round; the author can
 *         attach the swap they made later (tx hash + amount received). No funds, no admin, no upgrade.
 */
const DEPLOYED = {
  lens: "0x93cefe98f6ebba65c633267aaf24600ee3fac5bd" as string,
  log: "0xe895b34b6d1bfbcdbe6e10a90796ec485b9682a4" as string,
  /** Block of the log's deployment transaction (log scans start here). */
  block: 127322453,
  logTx: "0x006cbcb12fbb9c36e890a981f9677a3ceec226c9cf7f4706771de98c83dc6663" as string,
  /** Block and transaction of the lens's deployment. */
  lensBlock: 127322361,
  lensTx: "0xfdea6406289c9f810a93304253e2306a689e75e2a85a3a136d0d035f10e08a37" as string,
};

/**
 * Local tests only: NEXT_PUBLIC_TORRVA_TEST_CONTRACTS='{"lens":"0x…","log":"0x…","block":1}' at build time points a second build at
 * contracts on an anvil chain. Never set it on Vercel.
 */
function testOverride(): typeof DEPLOYED | null {
  const raw = process.env.NEXT_PUBLIC_TORRVA_TEST_CONTRACTS;
  if (!raw) return null;
  try {
    const v = { ...DEPLOYED, ...(JSON.parse(raw) as Partial<typeof DEPLOYED>) };
    return isAddress(v.log) ? v : null;
  } catch {
    return null;
  }
}

export const CONTRACTS = testOverride() ?? DEPLOYED;
export const lensLive = () => isAddress(CONTRACTS.lens);
export const logLive = () => isAddress(CONTRACTS.log);
export const CONTRACT_NAMES = { lens: "TorrvaQuoteLens", log: "TorrvaTicketLog" } as const;
