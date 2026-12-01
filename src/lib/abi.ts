import type { Abi } from "viem";
import artifacts from "@/lib/contracts/artifacts.json";

/* Every contract ABI the site calls, straight from the build artifacts, plus the token and feed reads. */

export const LENS_ABI = artifacts.contracts.TorrvaQuoteLens.abi as Abi;
export const LOG_ABI = artifacts.contracts.TorrvaTicketLog.abi as Abi;
export const LENS_RUNTIME = artifacts.contracts.TorrvaQuoteLens.runtime as `0x${string}`;

export const ERC20_ABI = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "a", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", name: "symbol", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
] as const satisfies Abi;

export const FEED_ABI = [
  { type: "function", name: "latestRoundData", stateMutability: "view", inputs: [], outputs: [{ type: "uint80" }, { type: "int256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint80" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", name: "description", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
] as const satisfies Abi;

export const NODE_INTERFACE_ABI = [
  {
    type: "function",
    name: "gasEstimateL1Component",
    stateMutability: "payable",
    inputs: [{ name: "to", type: "address" }, { name: "contractCreation", type: "bool" }, { name: "data", type: "bytes" }],
    outputs: [{ type: "uint64" }, { type: "uint256" }, { type: "uint256" }],
  },
] as const satisfies Abi;

/** ERC-20 Transfer(address,address,uint256). */
export const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
