/* Questions people ask before they trust a quote ticket. Shown on the home page and as FAQ structured data. */
export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is the ticket a real quote?",
    a: "Yes, for the block it was read at. TorrvaQuoteLens runs the Uniswap v3 pool's own swap up to the point where the pool asks to be paid, then stops, so the amount out is exactly what that pool would give at that block. The pool can move before you swap, so treat it as an estimate.",
  },
  {
    q: "What is the reference price?",
    a: "The latest round of the Chainlink feed for the same stock on Robinhood Chain, shown with its round time. The 24/5 feeds pause from Friday 20:00 to Sunday 20:00 New York time, so at weekends the ticket says Last close instead of Live round. Where a 24/7 feed exists it is shown as well.",
  },
  {
    q: "Why is the price on screen not the price I pay?",
    a: "The screen price is the pool's mid price. A swap also pays the pool fee and moves the price against you as it fills, more for a bigger order, and the network fee is added on top. The ticket shows all three for your exact size.",
  },
  {
    q: "Which pools and tokens are covered?",
    a: "Official Robinhood stock tokens that have a Chainlink feed and at least one Uniswap v3 pool against USDG holding USDG. The list is proven on chain (see /api/markets). Uniswap v4 pools and other venues are not quoted by this version.",
  },
  {
    q: "Does Torrva swap for me?",
    a: "No. Torrva compares; you swap wherever you choose. Swapping from the site is a Concept, not built. Torrva never holds funds and never signs for you.",
  },
  {
    q: "Do I need a wallet or the token?",
    a: "No. Tickets, the size ladder, the markets board and the dry run work without a wallet and without any token. A wallet is only needed to stamp a ticket on chain or attach your swap to it.",
  },
];
