import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expectedRuntime, verifyDeployment } from "./verify-lib.mjs";

const A = (n) => `0x${n.toString(16).padStart(40, "0")}`;
const LENS = A(0x1e5);
const LOG = A(0x109);
const TX1 = `0x${"ab".repeat(32)}`;
const TX2 = `0x${"cd".repeat(32)}`;
const ART = JSON.parse(readFileSync(new URL("../src/lib/contracts/artifacts.json", import.meta.url), "utf8")).contracts;
const W = (n) => `0x${n.toString(16).padStart(64, "0")}`;

function chain(over = {}) {
  const codes = { [LENS]: expectedRuntime(ART, "TorrvaQuoteLens"), [LOG]: expectedRuntime(ART, "TorrvaTicketLog"), ...over.codes };
  const txs = {
    [TX1]: { input: over.lensInput ?? ART.TorrvaQuoteLens.creation, to: null, created: LENS, status: "0x1" },
    [TX2]: { input: over.logInput ?? ART.TorrvaTicketLog.creation, to: over.to ?? null, created: over.created ?? LOG, status: over.status ?? "0x1" },
  };
  return async (method, params) => {
    if (method === "eth_chainId") return over.chainId ?? "0x1237";
    if (method === "eth_getCode") return codes[params[0]] ?? "0x";
    if (method === "eth_call") {
      const d = params[0].data;
      if (d === "0xe22b1552") return over.maxLegs ?? W(8);
      if (d === "0xac1629d1") return W(604800);
      if (d === "0xcfbd900f") return W(3);
      return "0x";
    }
    if (method === "eth_getTransactionByHash") return txs[params[0]] ? { input: txs[params[0]].input, to: txs[params[0]].to } : null;
    if (method === "eth_getTransactionReceipt") return txs[params[0]] ? { status: txs[params[0]].status, contractAddress: txs[params[0]].created } : null;
    throw new Error(method);
  };
}
const run = (over = {}, args = {}) => verifyDeployment({ lens: LENS, lensTx: TX1, log: LOG, logTx: TX2, rpc: chain(over), ART, ...args });

test("neither contract has immutables (runtime must match byte for byte)", () => {
  assert.equal(ART.TorrvaQuoteLens.immutables.length, 0);
  assert.equal(ART.TorrvaTicketLog.immutables.length, 0);
});

test("a faithful deployment of both matches", async () => {
  const r = await run();
  assert.equal(r.ok, true, r.lines.join("\n"));
  assert.equal(r.lines.filter((l) => l.startsWith("OK")).length, 1 + 3 + 4);
});

test("wrong chain, swapped code, wrong probe, wrong tx or no tx fail", async () => {
  assert.equal((await run({ chainId: "0x1" })).ok, false);
  assert.equal((await run({ codes: { [LOG]: expectedRuntime(ART, "TorrvaQuoteLens") } })).ok, false);
  assert.equal((await run({ maxLegs: W(9) })).ok, false);
  assert.equal((await run({ logInput: ART.TorrvaTicketLog.creation + "00" })).ok, false);
  assert.equal((await run({ created: A(9) })).ok, false);
  assert.equal((await run({ status: "0x0" })).ok, false);
  assert.equal((await run({ to: A(5) })).ok, false);
  assert.equal((await run({}, { logTx: undefined })).ok, false);
});

test("one contract alone can be verified; none given fails", async () => {
  assert.equal((await verifyDeployment({ lens: LENS, lensTx: TX1, rpc: chain(), ART })).ok, true);
  assert.equal((await verifyDeployment({ rpc: chain(), ART })).ok, false);
});

test("an unreachable RPC fails, never passes", async () => {
  const r = await verifyDeployment({ lens: LENS, lensTx: TX1, rpc: async () => { throw new Error("down"); }, ART });
  assert.equal(r.ok, false);
});
