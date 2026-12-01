# Torrva

Torrva answers one question before a stock-token swap on Robinhood Chain: for the amount I type, what price per token do I really pay, and how far is it from the market reference? A price board compares one number with the market; a swap also pays the pool fee, moves the price as it fills and adds a network fee. Torrva prints a quote ticket for one stock token and one amount, read on chain at one block.

Compare stock-token swap quotes with the market price for your trade size. Quote tickets for stock tokens on Robinhood Chain.

## Read this before anything else

This repository is the working code behind https://torrva.xyz.

- **What runs today.** The ticket counter (`/ticket`) and its API (`GET /api/quote`): pick one of 26 stock tokens and an amount, and get the tokens received, the network fee in USD, the price per token after fees, the Chainlink reference price with its round time ("Live round", "Older round" or "Last close"), and the gap in % and in USD, plus a ladder of $100 / $1k / $10k from the same pool at the same block. No wallet is needed. The owner's example (close $100, screen $98, $1,000 buys 10 tokens, the price paid is $100) is available as a labelled simulation (`/ticket?sim=1`), never mixed with live data.
- **Where the numbers come from.** Robinhood Chain itself: official Robinhood stock tokens proven by their contract code (never by ticker), Chainlink stock feeds (24/5, and 24/7 where they exist), Chainlink ETH/USD and USDG/USD, every Uniswap v3 stock/USDG pool reported by the Uniswap v3 factory, the gas price and the L1 data part from the chain's NodeInterface.
- **How a quote is made.** `TorrvaQuoteLens` runs the pool's own swap and stops it when the pool asks to be paid (the callback reverts with the amounts), so nothing moves. The browser recomputes every price from the raw amounts and shows "Math matches the lens" only when each value is equal to the last unit.
- **The contracts.** `TorrvaQuoteLens` (stateless) and `TorrvaTicketLog` (anyone stamps a ticket; the contract quotes the pool itself in the same transaction and stores it with the reference round; the author may attach the swap they made later). Both are deployed on Robinhood Chain (lens `0x93cefe98f6ebba65c633267aaf24600ee3fac5bd`, log `0xe895b34b6d1bfbcdbe6e10a90796ec485b9682a4`), verified on Blockscout, and the site reads them directly; a dry run shows the exact `stamp()` call and what the contract answers before any wallet opens.
- **What nothing here claims.** A ticket is a reading at one block, not a promise: the pool can move before you swap. Uniswap v4 pools and other DEXes are not quoted, so a better price elsewhere is possible. Torrva does not swap for anyone (swapping from the site is a Concept). $TORRVA has no promised value. Not financial advice.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages (`/`, `/ticket`, `/markets`, `/log`, `/method`, `/token`, `/api-docs`) and API routes (`/api/quote`, `/api/markets`, `/api/dryrun`, `/api/log`, `/api/proof`, `/api/health`, `/api/chain`, `/api/rpc`). |
| `src/components/` | The ticket counter and printed ticket, markets board, ticket log, home sections, wallet dialog. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `contracts.ts` (deployed addresses), `dex.ts` (chain addresses read), `markets.generated.ts` (the proven market list). |
| `src/lib/ticket/` | The bigint twin of the contract math, the ticket builder and cross-check, the reference-session rules, the labelled simulation. |
| `src/lib/server/` | One-block quote reads, the markets board, the dry run, the ticket log scan, rate limits. |
| `contracts/` | Solidity sources (`src/`) and Foundry tests (`test/`, including fork tests). |
| `scripts/` | `resolve-markets` (rebuilds the market list from chain), `fetch-token-logos` (logo tiles for every listed stock token, USDG and ETH, after checking the company name and price against the token's Chainlink reference), `verify-deployment`, the contract artifact builder. |
| `public/` | Static images and icons. |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test --no-match-contract Fork
forge test --match-contract Fork --fork-url <robinhood rpc> --evm-version cancun
```

### What was checked for this snapshot

2026-11-30 (UTC), Node.js 25.8.2, forge 1.5.1: `npm run typecheck` exit 0; `npm test` 39 pass / 0 fail (ticket math parity with the contract incl. a one-unit cross-check failure, the order example, 24/5 vs 24/7 vs last-close sessions, the fee formula, best pool, no-pool message, reason bits matching the Solidity, relay, rate limit, store, verify-deployment); `npm run build` 25 routes; `forge test --no-match-contract Fork` 32 passed (29 unit, hostile and fuzz tests, 3 stateful invariants); the 5 fork tests passed against Robinhood Chain (`--evm-version cancun`; a $1,000 NVDA quote through the lens measured 458,294 gas for a three-size ladder). An end-to-end run on an anvil fork of Robinhood Chain (chain id 4663) with both contracts created there and injected test wallets passed 11 of 11 steps: a live NVDA ticket with no wallet and the browser math check, the labelled order example, bad input refused, the stamp dry run, a stamp with a wallet, attaching a token transfer (standing in for a swap) and checking it against the receipt, a second wallet refused, `/api/proof` event counts, the wallet dialog, the navbar at 360 / 390 / 1440 px, and the markets board (on the fork only 8 of 26 rows were quoted before the fork's one-slot-at-a-time reads timed out; the other rows said why). `verify-deployment` printed MATCH for the fork deployment and MISMATCH with the two addresses swapped; the owner deploy page (removed after the mainnet deploy) answered 200 on localhost and 404 for the public host name. Against Robinhood Chain itself, the production build quoted all 26 markets on the board at block 126,303,179. Contract creation gas on the fork: TorrvaQuoteLens 1,454,698, TorrvaTicketLog 1,830,739. 

2026-12-01 (UTC), after the mainnet deployment: both creation receipts have status 1 (TorrvaQuoteLens block 127,322,361, TorrvaTicketLog block 127,322,453) and their contract addresses match; `npm run verify-deployment` against Robinhood Chain printed MATCH (runtime and creation input byte for byte, no constructor arguments, `MAX_LEGS() = 8`, `ATTACH_WINDOW() = 604800`, `ticketCount() = 0`); a direct `quoteLadder` call on the deployed lens for $1,000 of NVDA returned the same reference price as the Chainlink feed's latest round ($158.69) and a price per token of $158.92 (+0.14% before the network fee); both contracts are verified on Blockscout; `npm run typecheck` exit 0, `npm test` 39 pass / 0 fail, `npm run build` 24 routes; the production build printed an NVDA ticket from the deployed lens with "Math matches the lens (9 values checked in this browser)" and a stamp dry run against the deployed log answered `checkStamp = 0`. No ticket has been stamped yet.

2026-12-01 (UTC), token logos: `node scripts/fetch-token-logos.mjs` built 28 tiles (all 26 listed stock tokens, USDG and ETH), none missing. Every stock ticker's public quote named the same company as the token and its price sat within 0.6% of the token's Chainlink reference, except SNDK: same company, but its public price was about one eighth of the Chainlink reference that day (the public quote was marked when-issued, which points to a pending split); the logo is the same company's either way. `npm run typecheck` exit 0, `npm test` 41 pass / 0 fail, `npm run build` 24 routes; on the production build the ticket picker showed 26 logos, the markets board 26, the home list 26 plus the ticket's USDG and ETH rows, with no broken image and no horizontal scroll at 1440 and 390 px.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:7140. Tickets work with no configuration (they read the deployed lens through the public Robinhood Chain RPC). Without `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` the wallet dialog shows WalletConnect as "Not configured on this site yet".

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| TorrvaQuoteLens | `0x93cefe98f6ebba65c633267aaf24600ee3fac5bd` (block 127,322,361, tx `0xfdea6406289c9f810a93304253e2306a689e75e2a85a3a136d0d035f10e08a37`) | [Blockscout](https://robinhoodchain.blockscout.com/address/0x93cefe98f6ebba65c633267aaf24600ee3fac5bd?tab=contract) |
| TorrvaTicketLog | `0xe895b34b6d1bfbcdbe6e10a90796ec485b9682a4` (block 127,322,453, tx `0x006cbcb12fbb9c36e890a981f9677a3ceec226c9cf7f4706771de98c83dc6663`) | [Blockscout](https://robinhoodchain.blockscout.com/address/0xe895b34b6d1bfbcdbe6e10a90796ec485b9682a4?tab=contract) |

`TorrvaQuoteLens.quoteLadder(pool, tokenIn, amountsIn[], feed)` accepts only pools the Uniswap v3 factory reports for their own tokens and fee, and returns the feed's round, the pool's state, and for up to eight sizes the amount out, the price per token, the gap to the reference and the measured swap gas. `TorrvaTicketLog.stamp(pool, tokenIn, amountIn, feed, ticketHash)` quotes the pool itself and stores the ticket with the reference round and the block; `attachSwap(id, txHash, receivedOut)` is open to the ticket's author once, within 7 days; `checkStamp` and `checkAttach` return reason bits so a refusal is explained before any wallet opens. Both have no owner, no admin, no fee, no upgrade, accept no ether and hold no tokens.

## Verify a deployment

```
npm run verify-deployment -- --lens 0x93cefe98f6ebba65c633267aaf24600ee3fac5bd --lens-tx 0xfdea6406289c9f810a93304253e2306a689e75e2a85a3a136d0d035f10e08a37 --log 0xe895b34b6d1bfbcdbe6e10a90796ec485b9682a4 --log-tx 0x006cbcb12fbb9c36e890a981f9677a3ceec226c9cf7f4706771de98c83dc6663
```

The script compares the bytecode on Robinhood Chain with the build in this repository (runtime and creation input, byte for byte) and checks that each contract answers its own constants; it prints MATCH or the first difference.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect.

## Data sources and limits

- Every ticket is read at one block. Quotes cover Uniswap v3 stock/USDG pools from one factory; the ticket uses the pool returning the most tokens and lists the others.
- References are Chainlink rounds on Robinhood Chain. The 24/5 stock feeds pause from Friday 20:00 to Sunday 20:00 New York time; the ticket then says "Last close". Exchange holidays are not detected; the round's age is always shown.
- 1 USDG is counted as $1; the USDG/USD feed is shown next to every ticket.
- Network fee = (swap gas measured by the lens + a fixed 60,000 router allowance + the L1 data part) × gas price × ETH/USD. Your wallet's own estimate for the real swap is what you pay.
- The market list (`src/config/markets.generated.ts`) is rebuilt with `npm run resolve-markets`; each row passed its checks on chain at the block written in the file.
- Quotes are cached 12 seconds and the board 60 seconds; failures are never cached. 20 quotes a minute per network.

## Token

$TORRVA is the community token of Torrva on Robinhood Chain. Contract address: `0xf4a1b27bd01cfe98eb843b9f168c55306278e6b6` ([explorer](https://robinhoodchain.blockscout.com/token/0xf4a1b27bd01cfe98eb843b9f168c55306278e6b6)), also on https://torrva.xyz/token; launchpad Pons. It has no promised value. Token features (Concept, not built: watch tickets, more API quotes, more venues per ticket); everything above works without the token.

## Deploy your own

Import the repository into a Next.js host (preset Next.js, root `./`). Optional environment variables:

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | Server RPC for Robinhood Chain (needs `eth_call` and `eth_getLogs`) | `https://…` |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | Browser RPC override | `https://…` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect in the wallet dialog | 32 hex characters |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Shared rate limits across instances | `https://…`, token |
| `STORE_KEY_PREFIX` | Key prefix in that store | default `torrva:` |

After the deploy: `/` and `/ticket` answer 200, `/api/quote?t=NVDA&usd=1000` returns pools, `/api/proof` shows chain id 4663. Contracts: deploy `TorrvaQuoteLens` and `TorrvaTicketLog` (no constructor arguments), for example with `forge create` from `contracts/`, put the addresses, block and creation tx into `src/config/contracts.ts`, then run `npm run verify-deployment`.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test`, `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the token, the amount, the block and what you expected. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. If that tab does not offer it, write to security@torrva.xyz. The contracts, the API routes, the RPC relay and transaction building are in scope; wallets, RPC providers, explorers and pools are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). Self-hosted fonts: Plus Jakarta Sans, Poppins and Chivo Mono, all under the SIL Open Font License (`src/fonts/OFL-*.txt`). Wallet logos in `public/wallets/` belong to their projects and are used only to identify the wallet. Company, fund and token logos in `public/tokens/` (stock tokens, USDG, ETH) are trademarks of their owners, shown only to identify the asset; they are committed files built by `scripts/fetch-token-logos.mjs`, never loaded from a third-party host by the site. Robinhood, Chainlink and Uniswap are named only to identify the contracts read; Torrva is not affiliated with them. The Torrva name, logo and artwork belong to the project and are not licensed for reuse as a brand.
