/* Reason bits of TorrvaTicketLog (checkStamp / checkAttach / Refused), mirrored from contracts/src/TorrvaTicketLog.sol. */

export const REASONS: { bit: bigint; name: string; text: string }[] = [
  { bit: 1n, name: "R_NOT_FACTORY_POOL", text: "The pool is not a Uniswap v3 pool from the factory on Robinhood Chain" },
  { bit: 2n, name: "R_TOKEN_NOT_IN_POOL", text: "The token you pay with is not in this pool" },
  { bit: 4n, name: "R_ZERO_AMOUNT", text: "The amount is zero" },
  { bit: 8n, name: "R_AMOUNT_TOO_LARGE", text: "The amount is above the contract's limit" },
  { bit: 16n, name: "R_QUOTE_FAILED", text: "The pool did not return a quote for this size" },
  { bit: 32n, name: "R_PARTIAL_FILL", text: "The pool cannot fill the whole size" },
  { bit: 64n, name: "R_FEED_UNREADABLE", text: "The reference feed could not be read" },
  { bit: 128n, name: "R_BAD_DECIMALS", text: "A token in the pool has more than 18 decimals" },
  { bit: 256n, name: "R_NO_TICKET", text: "There is no ticket with this number" },
  { bit: 512n, name: "R_NOT_AUTHOR", text: "Only the wallet that stamped the ticket can attach its swap" },
  { bit: 1024n, name: "R_ALREADY_ATTACHED", text: "A swap is already attached to this ticket" },
  { bit: 2048n, name: "R_WINDOW_CLOSED", text: "The 7-day window to attach a swap has closed" },
  { bit: 4096n, name: "R_ZERO_TX", text: "The swap transaction hash is empty" },
  { bit: 8192n, name: "R_ZERO_RECEIVED", text: "The amount received is zero" },
];

export function reasonsOf(bits: bigint) {
  return REASONS.filter((r) => (bits & r.bit) !== 0n);
}
