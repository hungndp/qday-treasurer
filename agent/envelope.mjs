// envelope.mjs - owner-side task envelopes for QDay Treasurer.
//
// Work reaches the agent only as an owner-signed envelope: a JSON document
// listing the tasks (payments) the owner authorises, the allowlist of
// recipient addresses those tasks may pay, and an expiry. The owner signs it
// with a dedicated ed25519 instruction key; the agent (treasurer.mjs) verifies
// the signature against the pinned public key before executing anything.
// An unsigned, tampered or expired envelope is rejected before any broadcast.
//
//   node envelope.mjs init                     create the owner's envelope key
//   node envelope.mjs sign <tasks.json> <out>  sign a task list into an envelope
//
// The private key lives in ~/.config/qday/envelope.env (mode 600), never in
// the repo. The public key is pinned in envelope-pubkey.json (safe to commit).
import { readFileSync, writeFileSync, existsSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { ed25519 } from "@noble/curves/ed25519";

const DIR = join(homedir(), ".config", "qday");
const ENV_FILE = join(DIR, "envelope.env");
const PUB_FILE = join(dirname(fileURLToPath(import.meta.url)), "envelope-pubkey.json");
const hex = (b) => Buffer.from(b).toString("hex");

// Canonical payload: the exact object that is signed. Key order is fixed by
// construction here and in treasurer.mjs's reconstruction - do not reorder.
export const payloadOf = (e) => ({
  version: 1,
  issuedAt: e.issuedAt,
  expiresAt: e.expiresAt,
  nonce: e.nonce,
  allowlist: e.allowlist,
  tasks: e.tasks.map((t) => ({ name: t.name, to: t.to, qor: t.qor })),
});
export const canonical = (e) => JSON.stringify(payloadOf(e));

const readKey = () => {
  if (!existsSync(ENV_FILE)) throw new Error(`missing ${ENV_FILE}: run "node envelope.mjs init" first`);
  const line = readFileSync(ENV_FILE, "utf8").split("\n").find((l) => l.startsWith("ENVELOPE_ED25519_KEY="));
  return Uint8Array.from(Buffer.from(line.slice("ENVELOPE_ED25519_KEY=".length), "hex"));
};

const cmds = {
  init() {
    if (existsSync(ENV_FILE)) throw new Error(`${ENV_FILE} already exists; not overwriting`);
    const sk = randomBytes(32);
    writeFileSync(ENV_FILE, `# QDay Treasurer envelope-signing key. TESTNET only.\nENVELOPE_ED25519_KEY=${hex(sk)}\n`, { mode: 0o600 });
    chmodSync(ENV_FILE, 0o600);
    const pk = hex(ed25519.getPublicKey(sk));
    writeFileSync(PUB_FILE, JSON.stringify({ scheme: "ed25519", publicKey: pk, note: "Owner instruction-signing key for QDay Treasurer task envelopes. Public - safe to commit." }, null, 2) + "\n");
    console.log(`envelope key created; public key pinned in envelope-pubkey.json: ${pk.slice(0, 16)}...`);
  },
  sign(tasksFile, outFile) {
    const spec = JSON.parse(readFileSync(tasksFile, "utf8"));
    const now = Math.floor(Date.now() / 1000);
    const envelope = {
      ...payloadOf({
        issuedAt: new Date(now * 1000).toISOString(),
        expiresAt: new Date((now + (spec.validHours ?? 24) * 3600) * 1000).toISOString(),
        nonce: hex(randomBytes(8)),
        allowlist: spec.allowlist,
        tasks: spec.tasks,
      }),
    };
    const sig = ed25519.sign(new TextEncoder().encode(canonical(envelope)), readKey());
    writeFileSync(outFile, JSON.stringify({ ...envelope, signature: hex(sig) }, null, 2) + "\n");
    console.log(`signed envelope -> ${outFile}: ${envelope.tasks.length} tasks, allowlist ${envelope.allowlist.length} address(es), expires ${envelope.expiresAt}`);
  },
};

const [cmd, ...args] = process.argv.slice(2);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!cmds[cmd]) { console.log("usage: node envelope.mjs init | sign <tasks.json> <out.json>"); process.exit(cmd ? 1 : 0); }
  cmds[cmd](...args);
}
