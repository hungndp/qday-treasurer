// transfer.mjs - plain owner -> address QOR transfer on diana testnet.
// Build utility for QDay Treasurer setup (fund the gas wallet). Mirrors the
// broadcast helper in agent.mjs. Never prints key material.
//   node transfer.mjs <to> <QOR>
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, deriveUnifiedAccount } from "@qorechain/sdk";

const CHAIN_ID = "qorechain-diana";
const REST = "https://api-testnet.qore.host";
const RPC = "https://rpc-testnet.qore.host";
const OWNER_ENV = join(homedir(), ".config", "qday", "owner.env");

const env = Object.fromEntries(readFileSync(OWNER_ENV, "utf8").split("\n")
  .filter((l) => /^[A-Z0-9_]+=/.test(l))
  .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"(.*)"$/, "$1")]));

const [to, qor] = process.argv.slice(2);
const uqor = (BigInt(qor.split(".")[0]) * 1000000n + BigInt(((qor.split(".")[1] ?? "") + "000000").slice(0, 6))).toString();

const acc = await deriveUnifiedAccount(env.QORE_MNEMONIC, 0);
const a = await (await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${acc.cosmos}`)).json();
const base = a?.account?.base_account ?? a?.account ?? {};
const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: REST });
const transport = await StargateClient.connect(RPC);
try {
  const gasLimit = 400000;
  const fee = { amount: [{ denom: "uqor", amount: String(Math.ceil(gasLimit * 0.15)) }], gas: String(gasLimit) };
  const msg = { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: { fromAddress: acc.cosmos, toAddress: to, amount: [{ denom: "uqor", amount: uqor }] } };
  const res = await signer.signAndBroadcast(transport, { chainId: CHAIN_ID, accountNumber: BigInt(base.account_number ?? 0), sequence: BigInt(base.sequence ?? 0), memo: "fund gas wallet", messages: [msg], fee });
  console.log(res.code === 0 ? `sent ${qor} QOR ${acc.cosmos} -> ${to}  ${res.transactionHash}` : `REFUSED code ${res.code}: ${res.rawLog}`);
  if (res.code) process.exitCode = 1;
} finally { transport.disconnect(); }
