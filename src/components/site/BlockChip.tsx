"use client";

import { useChain } from "@/components/site/useChain";
import { CHAIN } from "@/config/brand";

/** Live head block of Robinhood Chain (from /api/chain); flashes mint on each new block. */
export function BlockChip() {
  const { data } = useChain();
  return (
    <a className="bl-chip" href={data?.block ? `${CHAIN.explorer}/block/${data.block}` : CHAIN.explorer} target="_blank" rel="noreferrer" data-testid="block-chip">
      <span className="live-dot" aria-hidden="true" />
      {CHAIN.name} block{" "}
      <span className="flash" key={data?.block ?? 0}>
        {data?.block ? data.block.toLocaleString("en-US") : "…"}
      </span>
    </a>
  );
}
