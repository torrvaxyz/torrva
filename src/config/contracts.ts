import { isAddress } from "@/config/brand";

/*
 * Torrva's own contracts on Robinhood Chain (chain 4663). Not deployed yet: the owner deploys them from the local /deploy page.
 *   lens  TorrvaQuoteLens: one eth_call returns the Chainlink round, the pool state and, for up to 8 sizes, the amount out,
 *         the price per token, the gap to the reference and the measured swap gas. Stateless. Until it is deployed the site places
 *         its compiled runtime code at a throwaway address for each eth_call (a state override); the answer is the same.
 *   log   TorrvaTicketLog: stamp() quotes the pool on chain and records the ticket with the reference round; the author can
 *         attach the swap they made later (tx hash + amount received). No funds, no admin, no upgrade.
 */
const DEPLOYED = {
  lens: "" as string,
  log: "" as string,
  /** Block of the log's deployment transaction (log scans start here). */
  block: 0,
  logTx: "" as string,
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
