import "server-only";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { CONTRACTS, lensLive, logLive } from "@/config/contracts";
import { ETH_USD_FEED } from "@/config/dex";
import { FEED_ABI } from "@/lib/abi";
import { rpcBatch } from "@/lib/server/chainread";

/* Light live facts for every page: head block and its time, gas price, Chainlink ETH/USD, and whether Torrva's contracts have code. */

export type ChainSnapshot = {
  block: number | null;
  time: number | null;
  gasPriceWei: string | null;
  ethUsd: { price: number; updatedAt: number; feed: string } | null;
  lensCode: boolean | null;
  logCode: boolean | null;
  readAt: number;
};

export async function readSnapshot(): Promise<ChainSnapshot> {
  const calls = [
    { method: "eth_getBlockByNumber", params: ["latest", false] },
    { method: "eth_gasPrice", params: [] },
    { method: "eth_call", params: [{ to: ETH_USD_FEED, data: encodeFunctionData({ abi: FEED_ABI, functionName: "latestRoundData" }) }, "latest"] },
    { method: "eth_getCode", params: [lensLive() ? CONTRACTS.lens : ETH_USD_FEED, "latest"] },
    { method: "eth_getCode", params: [logLive() ? CONTRACTS.log : ETH_USD_FEED, "latest"] },
  ];
  const r = await rpcBatch<unknown>(calls).catch(() => calls.map(() => null));
  const blk = r[0] as { number?: string; timestamp?: string } | null;
  let ethUsd: ChainSnapshot["ethUsd"] = null;
  try {
    if (typeof r[2] === "string" && r[2].length > 2) {
      const [, answer, , updatedAt] = decodeFunctionResult({ abi: FEED_ABI, functionName: "latestRoundData", data: r[2] as `0x${string}` });
      if (answer > 0n) ethUsd = { price: Number(answer) / 1e8, updatedAt: Number(updatedAt), feed: ETH_USD_FEED };
    }
  } catch {
    ethUsd = null;
  }
  const has = (x: unknown) => typeof x === "string" && x.length > 2;
  return {
    block: blk?.number ? Number(BigInt(blk.number)) : null,
    time: blk?.timestamp ? Number(BigInt(blk.timestamp)) : null,
    gasPriceWei: typeof r[1] === "string" ? BigInt(r[1]).toString() : null,
    ethUsd,
    lensCode: lensLive() ? has(r[3]) : null,
    logCode: logLive() ? has(r[4]) : null,
    readAt: Date.now(),
  };
}
