"use client";

import { useState } from "react";
import artifacts from "@/lib/contracts/artifacts.json";
import { CHAIN } from "@/config/brand";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { explain, waitForReceipt } from "@/lib/client";

/* Deploys TorrvaQuoteLens and TorrvaTicketLog from the owner's wallet and prints what to paste into src/config/contracts.ts. */
const NAMES = ["TorrvaQuoteLens", "TorrvaTicketLog"] as const;

export function DeployPanel() {
  const wallet = useWallet();
  const { open } = useWalletModal();
  const [out, setOut] = useState<Record<string, { address: string; block: number; tx: string }>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  async function deploy(name: (typeof NAMES)[number]) {
    setErr(null);
    setBusy(name);
    try {
      const hash = await wallet.sendTransaction({ data: artifacts.contracts[name].creation });
      const r = await waitForReceipt(hash, 300_000);
      if (!r.ok || !r.contractAddress) throw new Error("The deployment reverted.");
      setOut((o) => ({ ...o, [name]: { address: r.contractAddress!, block: r.blockNumber, tx: hash } }));
    } catch (e) {
      setErr(explain(e));
    } finally {
      setBusy(null);
    }
  }
  const lens = out.TorrvaQuoteLens;
  const log = out.TorrvaTicketLog;
  return (
    <section className="wrap pb-10">
      <div className="panel mx-auto grid max-w-[760px] gap-5 p-6" data-testid="deploy-panel">
        {NAMES.map((n) => {
          const a = artifacts.contracts[n];
          return (
            <div key={n} className="grid gap-2">
              <span className="text-[16px]">{n}</span>
              <span className="faint text-[12.5px]">
                Creation code {(a.creation.length - 2) / 2} bytes, sha256 {a.sha256.slice(0, 16)}…, no constructor arguments. Network: {CHAIN.name} ({CHAIN.id}).
              </span>
              {!wallet.address ? (
                <button type="button" className="btn btn-pale btn-sm w-fit" onClick={open}>
                  Connect the owner wallet
                </button>
              ) : !wallet.onChain ? (
                <button type="button" className="btn btn-pale btn-sm w-fit" onClick={wallet.switchNetwork}>
                  Switch to {CHAIN.name}
                </button>
              ) : (
                <button type="button" className="btn btn-mint btn-sm w-fit" disabled={busy !== null || Boolean(out[n])} onClick={() => deploy(n)} data-testid={`deploy-${n}`}>
                  {busy === n ? "Waiting for the receipt…" : out[n] ? `Deployed at ${out[n].address}` : `Deploy ${n}`}
                </button>
              )}
            </div>
          );
        })}
        {err ? <p className="tv-alert m-0">{err}</p> : null}
        {lens || log ? (
          <pre className="code" data-testid="deploy-out">
            {`lens: "${lens?.address ?? ""}",\nlog: "${log?.address ?? ""}",\nblock: ${log?.block ?? 0},\nlogTx: "${log?.tx ?? ""}",\n// lens tx: ${lens?.tx ?? ""}`}
          </pre>
        ) : null}
        <p className="faint m-0 text-[13px]">
          Then paste the lines into DEPLOYED in src/config/contracts.ts, run npm run verify-deployment -- --lens … --lens-tx … --log … --log-tx …, verify the source
          with the kit in referensi/explorer, and remove this page.
        </p>
      </div>
    </section>
  );
}
