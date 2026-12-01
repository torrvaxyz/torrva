"use client";

import { CHAIN } from "@/config/brand";
import { MARKETS } from "@/config/markets.generated";
import { CountUp } from "@/components/site/CountUp";
import { gwei, useChain } from "@/components/site/useChain";

/* Stats strip (reference: one rounded panel, four columns). Ours shows live chain facts only, each from /api/chain. */
export function LiveStats() {
  const { data } = useChain();
  const g = data?.gasPriceWei ? Number(gwei(data.gasPriceWei)) : null;
  return (
    <div className="panel cols-4 overflow-hidden" data-testid="live-stats" data-reveal>
      <div className="p-6 sm:p-8">
        <span className="mint text-[14px]">{CHAIN.name} block</span>
        <div className="num mt-3 text-[30px] text-[#c9cfce] sm:text-[34px]">
          <CountUp value={data?.block ?? null} testid="stat-block" />
        </div>
        <span className="faint text-[12px]">head block, refreshed every 20 s</span>
      </div>
      <div className="p-6 sm:p-8">
        <span className="mint text-[14px]">Stock tokens quoted</span>
        <div className="num mt-3 text-[30px] text-[#c9cfce] sm:text-[34px]">
          <CountUp value={MARKETS.length} />
        </div>
        <span className="faint text-[12px]">proven on chain, with a Chainlink feed and a Uniswap v3 pool</span>
      </div>
      <div className="p-6 sm:p-8">
        <span className="mint text-[14px]">Gas price</span>
        <div className="num mt-3 text-[30px] text-[#c9cfce] sm:text-[34px]">{g === null ? "—" : `${gwei(data?.gasPriceWei)} gwei`}</div>
        <span className="faint text-[12px]">eth_gasPrice now</span>
      </div>
      <div className="p-6 sm:p-8">
        <span className="mint text-[14px]">ETH / USD</span>
        <div className="num mt-3 text-[30px] text-[#c9cfce] sm:text-[34px]">
          <CountUp value={data?.ethUsd?.price ?? null} digits={2} prefix="$" />
        </div>
        <span className="faint text-[12px]">Chainlink round, prices the network fee</span>
      </div>
    </div>
  );
}
