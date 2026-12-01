// evm-leg.mjs - the QDay Treasurer's EVM leg: a scoped EVM window + one
// agent action inside it, on QoreChain diana testnet. Never prints key material.
//
//   node evm-leg.mjs status   owner account, PQC key, window, EVM balance
//   node evm-leg.mjs run      open a scoped window (hybrid-signed), deploy the
//                             DcaCounter, record ONE DCA tick inside the
//                             window, read the window budget back on chain.
//
// Why a window at all: on QoreChain an EVM transaction is admitted only from
// an account with a registered ML-DSA-87 key AND a live authorisation window.
// The window is opened by a native-lane message signed hybrid
// (secp256k1 + ML-DSA-87) - a leaked classical key alone can never open one.
// The window is the EVM lane's spending rule: blocks / tx count / value cap,
// enforced by the chain, exactly like the authenticator rules on the native
// lane. Window mechanics follow the fest's workshop-1 qday-counter and
// workshop-2 qday-vault examples (Apache-2.0, QoreChain).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { StargateClient } from "@cosmjs/stargate";
import {
  EthNativeSigner, deriveUnifiedAccount, fetchPqcStatus, openEvmWindowMsg,
} from "@qorechain/sdk";
import { evmWindowStatus } from "@qorechain/evm";
import { createPublicClient, createWalletClient, defineChain, http, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const CHAIN_ID = "qorechain-diana";
const REST = process.env.QORE_REST ?? "https://api-testnet.qore.host";
const RPC = process.env.QORE_RPC ?? "https://rpc-testnet.qore.host";
const EVM_RPC = process.env.QORE_EVM_RPC ?? "https://evm-testnet.qore.host";
const EXPLORER = "https://explore.qore.network/tx/";
const DIR = process.env.QDAY_DIR ?? join(homedir(), ".config", "qday");
const OWNER_ENV = process.env.OWNER_ENV ?? join(DIR, "owner.env");
const HERE = dirname(fileURLToPath(import.meta.url));
const RESULT_FILE = join(HERE, "evm-run-result.json");

// The window this leg asks for: ~600 blocks, 3 EVM txs, 2 QOR total
// (value + max fees, in uqor). Sized in PLAN.md section 3.
const WINDOW = { blocks: 600n, maxTxs: 3n, maxValue: 2000000n };
// The one agent action: a single DCA tick of 0.4 QOR notional, echoing the
// envelope run's DCA task on the native lane.
const DCA_TICK_UQOR = 400000n;
const MAX_FEE = 250000000000n; // 250 gwei cap; base fee is ~100 gwei
const TIP = 10000000000n; // 10 gwei

const chain = defineChain({
  id: 9800,
  name: "QoreChain Testnet",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [EVM_RPC] } },
  blockExplorers: { default: { name: "QoreChain Explorer", url: "https://explore.qore.network" } },
});
const DCA_ABI = parseAbi([
  "function ticks() view returns (uint256)",
  "function totalUqor() view returns (uint256)",
  "function recordDca(uint256 amountUqor)",
]);

const readEnv = (file) => {
  if (!existsSync(file)) throw new Error(`missing ${file}: run "node agent.mjs owner-init" first`);
  return Object.fromEntries(readFileSync(file, "utf8").split("\n").filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"(.*)"$/, "$1")]));
};
const owner = async () => deriveUnifiedAccount(readEnv(OWNER_ENV).QORE_MNEMONIC, 0);

async function getJson(path) {
  const r = await fetch(`${REST}${path}`);
  return r.status === 200 ? r.json() : null;
}

// Sign hybrid with the owner's keys and broadcast on the native lane
// (same pattern as agent.mjs).
async function broadcast(acc, messages, memo) {
  const a = await getJson(`/cosmos/auth/v1beta1/accounts/${acc.cosmos}`);
  const base = a?.account?.base_account ?? a?.account ?? {};
  const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: REST });
  const transport = await StargateClient.connect(RPC);
  const req = { chainId: CHAIN_ID, accountNumber: BigInt(base.account_number ?? 0), sequence: BigInt(base.sequence ?? 0), memo, messages };
  try {
    let gasLimit = 800000;
    try { const sim = await signer.simulate?.(transport, req); if (sim) gasLimit = Math.ceil(Number(sim) * 1.4); } catch { /* keep the generous default */ }
    const fee = { amount: [{ denom: "uqor", amount: String(Math.ceil(gasLimit * 0.15)) }], gas: String(gasLimit) };
    return await signer.signAndBroadcast(transport, { ...req, fee });
  } finally { transport.disconnect(); }
}

// The chain's own verdict on a native tx: code + hybrid check event.
async function onChain(hash) {
  for (let i = 0; i < 20; i++) {
    const t = await getJson(`/cosmos/tx/v1beta1/txs/${hash}`);
    if (t) {
      const ev = t.tx_response.events.filter((e) => e.type === "pqc_hybrid_verify")
        .map((e) => Object.fromEntries(e.attributes.map((x) => [x.key, x.value])));
      return { code: t.tx_response.code, hybrid: ev.some((e) => e.status === "verified") };
    }
    await new Promise((s) => setTimeout(s, 3000));
  }
  return null;
}

const fmtWindow = (w) => w.found
  ? `blocks left ${w.remainingBlocks}, txs left ${w.remainingTxs}, value left ${w.remainingValue} uqor (used ${w.usedTxs}/${w.maxTxs} txs, ${w.usedValue}/${w.maxValue} uqor, expires at height ${w.expiryHeight})`
  : "none";

async function status() {
  const o = await owner();
  const pqc = await fetchPqcStatus({ rest: REST, address: o.cosmos });
  const w = await evmWindowStatus({ rest: REST, address: o.cosmos });
  const pub = createPublicClient({ chain, transport: http() });
  const bal = await pub.getBalance({ address: o.evm });
  console.log(`owner       ${o.cosmos}`);
  console.log(`evm         ${o.evm}  balance ${Number(bal) / 1e18} QOR`);
  console.log(`PQC key     ${pqc.registered ? "registered" : "NOT registered"}`);
  console.log(`window      ${fmtWindow(w)}`);
}

async function run() {
  const o = await owner();
  const result = { startedAt: new Date().toISOString(), ownerCosmos: o.cosmos, ownerEvm: o.evm };
  const save = () => writeFileSync(RESULT_FILE, JSON.stringify(result, null, 2) + "\n");

  const pqc = await fetchPqcStatus({ rest: REST, address: o.cosmos });
  if (!pqc.registered) throw new Error("owner has no registered ML-DSA-87 key; run: node agent.mjs register owner");
  console.log(`owner ${o.cosmos} (${o.evm}) - ML-DSA-87 key registered`);

  const before = await evmWindowStatus({ rest: REST, address: o.cosmos });
  console.log(`window before: ${fmtWindow(before)}`);
  result.windowBefore = { found: before.found, live: before.live };

  // 1. Open the scoped window - hybrid-signed native transaction.
  const msg = openEvmWindowMsg({ sender: o.cosmos, blocks: WINDOW.blocks, maxTxs: WINDOW.maxTxs, maxValue: WINDOW.maxValue });
  const res = await broadcast(o, [msg], "QDay Treasurer: open scoped EVM window");
  if (res.code) throw new Error(`window open REFUSED code ${res.code}: ${res.rawLog}`);
  const check = await onChain(res.transactionHash);
  result.windowOpenTx = res.transactionHash;
  result.windowOpenHybridVerified = check?.hybrid ?? false;
  result.windowParams = { blocks: String(WINDOW.blocks), maxTxs: String(WINDOW.maxTxs), maxValueUqor: String(WINDOW.maxValue) };
  save();
  console.log(`window opened: ${res.transactionHash}  hybrid ML-DSA-87: ${check?.hybrid ? "verified" : "NOT VERIFIED"}`);
  console.log(`               ${EXPLORER}${res.transactionHash}`);

  // 2. Wait until the chain reports the window live (opening also advanced
  //    the account's EVM nonce; viem reads it fresh for every tx).
  let w = null;
  for (let i = 0; i < 30; i++) {
    w = await evmWindowStatus({ rest: REST, address: o.cosmos });
    if (w.found && w.live) break;
    await new Promise((s) => setTimeout(s, 3000));
  }
  if (!w?.live) throw new Error("window did not go live within ~90 s");
  result.windowAfterOpen = { remainingBlocks: String(w.remainingBlocks), remainingTxs: String(w.remainingTxs), remainingValueUqor: String(w.remainingValue), expiryHeight: String(w.expiryHeight) };
  save();
  console.log(`window live:   ${fmtWindow(w)}`);

  // 3. Inside the window: deploy the DcaCounter, then ONE agent action.
  const artifact = JSON.parse(readFileSync(join(HERE, "..", "contracts", "DcaCounter.json"), "utf8"));
  const account = privateKeyToAccount(o.privateKey);
  const pub = createPublicClient({ chain, transport: http() });
  const wallet = createWalletClient({ account, chain, transport: http() });
  result.evmBalanceBeforeWei = String(await pub.getBalance({ address: o.evm }));

  const deployHash = await wallet.deployContract({
    abi: artifact.abi, bytecode: artifact.bytecode,
    gas: 600000n, maxFeePerGas: MAX_FEE, maxPriorityFeePerGas: TIP,
  });
  const deployRc = await pub.waitForTransactionReceipt({ hash: deployHash });
  if (deployRc.status !== "success") throw new Error(`deploy failed: ${deployHash}`);
  const contract = deployRc.contractAddress;
  result.deployTx = deployHash;
  result.contract = contract;
  save();
  console.log(`counter deployed: ${contract}  tx ${deployHash} (block ${deployRc.blockNumber})`);

  const ticks0 = await pub.readContract({ address: contract, abi: DCA_ABI, functionName: "ticks" });
  result.ticksBefore = String(ticks0);
  console.log(`ticks before: ${ticks0}`);

  const dcaHash = await wallet.writeContract({
    address: contract, abi: DCA_ABI, functionName: "recordDca", args: [DCA_TICK_UQOR],
    gas: 120000n, maxFeePerGas: MAX_FEE, maxPriorityFeePerGas: TIP,
  });
  const dcaRc = await pub.waitForTransactionReceipt({ hash: dcaHash });
  if (dcaRc.status !== "success") throw new Error(`recordDca failed: ${dcaHash}`);
  result.dcaTx = dcaHash;
  result.dcaBlock = String(dcaRc.blockNumber);
  save();
  console.log(`DCA tick recorded: ${dcaHash} (block ${dcaRc.blockNumber})`);
  console.log(`                   ${EXPLORER}${dcaHash}`);

  const ticks1 = await pub.readContract({ address: contract, abi: DCA_ABI, functionName: "ticks" });
  const total = await pub.readContract({ address: contract, abi: DCA_ABI, functionName: "totalUqor" });
  result.ticksAfter = String(ticks1);
  result.totalUqorAfter = String(total);
  result.evmBalanceAfterWei = String(await pub.getBalance({ address: o.evm }));
  console.log(`ticks after: ${ticks1}, total recorded: ${total} uqor`);

  // 4. Read the window budget back on chain.
  const after = await evmWindowStatus({ rest: REST, address: o.cosmos });
  result.windowFinal = {
    remainingBlocks: String(after.remainingBlocks), remainingTxs: String(after.remainingTxs),
    remainingValueUqor: String(after.remainingValue), usedTxs: String(after.usedTxs), usedValueUqor: String(after.usedValue),
  };
  result.finishedAt = new Date().toISOString();
  save();
  console.log(`window after:  ${fmtWindow(after)}`);
  console.log(`\nresult written to ${RESULT_FILE}`);
}

const [cmd] = process.argv.slice(2);
if (cmd === "status") status().catch((e) => { console.error(`error: ${e?.message ?? e}`); process.exitCode = 1; });
else if (cmd === "run") run().catch((e) => { console.error(`error: ${e?.message ?? e}`); process.exitCode = 1; });
else { console.log("usage: node evm-leg.mjs status|run"); process.exit(cmd ? 1 : 0); }
