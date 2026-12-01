// Checks behind `npm run verify-deployment` (pure: the caller passes the RPC function, so the rules are unit tested).
//
// How it decides that an address runs this repository's TorrvaQuoteLens / TorrvaTicketLog:
//   - Neither contract has constructor arguments or immutables, so its runtime code must equal this build's runtime byte for
//     byte, and its creation transaction's input must equal this build's creation code.
//   - A behaviour probe must answer: MAX_LEGS() = 8 on the lens, ATTACH_WINDOW() = 604800 and ticketCount() on the log.

export const NAMES = { lens: "TorrvaQuoteLens", log: "TorrvaTicketLog" };
export const CHAIN_ID = 4663;
const PROBES = {
  TorrvaQuoteLens: [{ sel: "0xe22b1552", label: "MAX_LEGS()", want: 8n }],
  TorrvaTicketLog: [
    { sel: "0xac1629d1", label: "ATTACH_WINDOW()", want: 604800n },
    { sel: "0xcfbd900f", label: "ticketCount()", want: null },
  ],
};

const isAddr = (a) => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);
const isTx = (h) => typeof h === "string" && /^0x[0-9a-fA-F]{64}$/.test(h);
const isHex = (h) => typeof h === "string" && /^0x[0-9a-fA-F]*$/.test(h);
const same = (a, b) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();

export const expectedRuntime = (ART, name) => ART[name].runtime.toLowerCase();

/** One contract: runtime, behaviour probes, creation tx. */
async function verifyOne({ name, address, tx, rpc, ART, ok, fail }) {
  if (!isAddr(address)) return fail(`${name}: no address given`);
  try {
    const c = await rpc("eth_getCode", [address, "latest"]);
    if (!isHex(c) || c.length <= 2) throw new Error(`no code at ${address}`);
    if (String(c).toLowerCase() === expectedRuntime(ART, name)) ok(`${name} at ${address}: runtime matches this build byte for byte`);
    else fail(`${name} at ${address}: runtime differs from this build`);
  } catch (e) {
    fail(`${name}: ${e.message}`);
  }
  for (const p of PROBES[name]) {
    try {
      const r = await rpc("eth_call", [{ to: address, data: p.sel }, "latest"]);
      if (!isHex(r) || r.length !== 66) fail(`${name}: ${p.label} did not answer`);
      else if (p.want !== null && BigInt(r) !== p.want) fail(`${name}: ${p.label} = ${BigInt(r)}, expected ${p.want}`);
      else ok(`${name}: ${p.label} = ${BigInt(r)}`);
    } catch (e) {
      fail(`${name}: ${p.label} unreadable: ${e.message}`);
    }
  }
  if (!isTx(tx)) return fail(`${name}: no valid creation tx given; runtime alone is not a full match`);
  try {
    const [t, rc] = await Promise.all([rpc("eth_getTransactionByHash", [tx]), rpc("eth_getTransactionReceipt", [tx])]);
    const want = ART[name].creation.toLowerCase();
    if (!t || !rc) fail(`${name}: creation tx ${tx} not found`);
    else if (rc.status !== "0x1") fail(`${name}: creation tx failed`);
    else if (!same(rc.contractAddress, address)) fail(`${name}: tx created ${rc.contractAddress}, not ${address}`);
    else if (t.to) fail(`${name}: tx has a recipient, not a deployment`);
    else if (String(t.input).toLowerCase() === want) ok(`${name}: creation input is exactly this build's creation code (no constructor arguments)`);
    else fail(`${name}: creation input differs from this build`);
  } catch (e) {
    fail(`${name}: creation tx unreadable: ${e.message}`);
  }
}

/** input: { lens, lensTx, log, logTx, rpc, ART } (either contract may be omitted). Returns { ok, lines }. */
export async function verifyDeployment({ lens, lensTx, log, logTx, rpc, ART }) {
  const lines = [];
  let failed = false;
  const ok = (m) => lines.push(`OK   ${m}`);
  const fail = (m) => {
    failed = true;
    lines.push(`FAIL ${m}`);
  };
  const done = () => ({ ok: !failed, lines });
  try {
    const id = await rpc("eth_chainId", []);
    if (Number(BigInt(id)) !== CHAIN_ID) {
      fail(`chain id ${id}, expected ${CHAIN_ID}`);
      return done();
    }
    ok(`chain id ${CHAIN_ID} (Robinhood Chain)`);
  } catch (e) {
    fail(`chain id unreadable: ${e.message}`);
    return done();
  }
  if (!lens && !log) {
    fail("give --lens <address> and/or --log <address>");
    return done();
  }
  if (lens) await verifyOne({ name: NAMES.lens, address: lens, tx: lensTx, rpc, ART, ok, fail });
  if (log) await verifyOne({ name: NAMES.log, address: log, tx: logTx, rpc, ART, ok, fail });
  return done();
}
