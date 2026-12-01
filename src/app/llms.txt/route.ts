import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CONTRACTS, lensLive, logLive } from "@/config/contracts";
import { MARKETS } from "@/config/markets.generated";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.slogan} ${BRAND.tagline} A quote ticket is one stock token and one USD amount: the tokens a Uniswap v3 pool on ${CHAIN.name} returns for that exact size (and for $100, $1k, $10k), the network fee in USD, the price paid per token after fees, the Chainlink reference price with its round time (live round vs last close), and the gap in % and in USD. Everything is read at one block through TorrvaQuoteLens; the browser recomputes the lens's arithmetic. ${MARKETS.length} official stock tokens are covered (proven on chain, never by ticker). Torrva does not swap and never signs for anyone. No token needed. Not affiliated with Robinhood.`,
    "",
    `Network: ${CHAIN.name} (chain ${CHAIN.id}), gas ETH`,
    `Ticket: ${BRAND.url}/ticket?t=NVDA&usd=1000 (order example as a labelled simulation: ${BRAND.url}/ticket?sim=1)`,
    `Quote API: GET ${BRAND.url}/api/quote?t=<symbol>&usd=<amount> (20 per minute per network)`,
    `Markets: GET ${BRAND.url}/api/markets (?board=1 adds a $1,000 quote per token)`,
    `Dry run of a stamp: GET ${BRAND.url}/api/dryrun?t=<symbol>&usd=<amount>`,
    `Ticket log: GET ${BRAND.url}/api/log`,
    `Proof of deployment: ${BRAND.url}/api/proof · health: ${BRAND.url}/api/health`,
    `Method: ${BRAND.url}/method · API notes: ${BRAND.url}/api-docs`,
    `TorrvaQuoteLens: ${lensLive() ? CONTRACTS.lens : "not deployed yet (the site runs its code by eth_call state override)"}`,
    `TorrvaTicketLog: ${logLive() ? CONTRACTS.log : "not deployed yet"}`,
    ...(hasGithub ? [`Source: ${BRAND.github}`] : []),
    ...(BRAND.hasX ? [`X: ${BRAND.x}`] : []),
  ];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
}
