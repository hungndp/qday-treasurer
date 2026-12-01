// treasurer.mjs - the QDay Treasurer agent loop.
//
//   node treasurer.mjs run <envelope.json> [report.md]
//
// 1. Verify the envelope: ed25519 signature against the owner's pinned key,
//    expiry, shape. Any failure rejects the WHOLE envelope before broadcast.
// 2. For each task: the recipient must be on the envelope's allowlist
//    (policy layer). Then payment is executed through the kit
//    (node agent.mjs pay), where the chain enforces the owner's on-chain
//    spending rules (protocol layer). Two distinct lines of defence.
// 3. After every payment that reached the chain, ask the chain for its
//    verdict (audit.mjs -> `qore-cli pq status`) and append it to
//    ../AUDIT-LOG.md. Audit failures never fail a payment.
// 4. Write a human-readable run report.
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ed25519 } from "@noble/curves/ed25519";
import { canonical } from "./envelope.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const pub = JSON.parse(readFileSync(join(HERE, "envelope-pubkey.json"), "utf8"));
const pk = Uint8Array.from(Buffer.from(pub.publicKey, "hex"));

function verify(env) {
  if (env.version !== 1) return `unsupported envelope version ${env.version}`;
  const sig = Uint8Array.from(Buffer.from(env.signature ?? "", "hex"));
  let ok = false;
  try { ok = ed25519.verify(sig, new TextEncoder().encode(canonical(env)), pk); } catch { ok = false; }
  if (!ok) return "signature does not verify against the owner's pinned key (unsigned or tampered envelope)";
  if (Date.parse(env.expiresAt) < Date.now()) return `envelope expired at ${env.expiresAt}`;
  if (!Array.isArray(env.tasks) || !Array.isArray(env.allowlist)) return "malformed envelope: tasks/allowlist missing";
  return null;
}

function pay(task) {
  try {
    const out = execFileSync("node", [join(HERE, "agent.mjs"), "pay", task.to, String(task.qor), task.name], { encoding: "utf8" });
    return { status: out.includes("PAID") ? "PAID" : "REFUSED", detail: out.trim().split("\n").map((l) => l.trim()).join(" ") };
  } catch (e) {
    const out = `${e.stdout ?? ""}`.trim();
    return { status: "REFUSED", detail: out.split("\n").map((l) => l.trim()).join(" ") || String(e.message) };
  }
}

const [, , cmd, file, reportFile] = process.argv;
if (cmd !== "run" || !file) { console.log("usage: node treasurer.mjs run <envelope.json> [report.md]"); process.exit(cmd ? 1 : 0); }

const env = JSON.parse(readFileSync(file, "utf8"));
const lines = [`# Treasurer run report`, ``, `- Envelope nonce: \`${env.nonce}\``, `- Issued: ${env.issuedAt} · Expires: ${env.expiresAt}`, `- Allowlist: ${env.allowlist.map((a) => `\`${a}\``).join(", ")}`, ``];
const bad = verify(env);
if (bad) {
  lines.push(`## ENVELOPE REJECTED`, ``, `Reason: ${bad}. Nothing was broadcast.`);
  console.log(lines.join("\n"));
  if (reportFile) writeFileSync(reportFile, lines.join("\n") + "\n");
  process.exit(1);
}
lines.push(`Signature verified against the owner's pinned key. Executing ${env.tasks.length} task(s).`, ``, `| Task | Amount | Result | Detail |`, `|---|---|---|---|`);
let audited = false;
function audit(hash, task, status) {
  try {
    const args = [join(HERE, "audit.mjs")];
    if (!audited) args.push("--section", `Treasurer run - live audit hook (${new Date().toISOString().slice(0, 10)})`);
    args.push("--note", `treasurer run ${env.nonce}: ${task} - ${status}`, hash);
    execFileSync("node", args, { encoding: "utf8" });
    audited = true;
    console.log(`- audit: pq status for ${hash.slice(0, 16)}... appended to AUDIT-LOG.md`);
  } catch { console.log("- audit: lookup failed (non-fatal)"); }
}
for (const t of env.tasks) {
  if (!env.allowlist.includes(t.to)) {
    lines.push(`| ${t.name} | ${t.qor} QOR | REJECTED BY POLICY | recipient ${t.to} is not on the envelope allowlist; never broadcast |`);
    console.log(`- ${t.name}: REJECTED BY POLICY (recipient not allowlisted)`);
    continue;
  }
  const r = pay(t);
  lines.push(`| ${t.name} | ${t.qor} QOR | ${r.status} | ${r.detail} |`);
  console.log(`- ${t.name}: ${r.status}`);
  const hash = r.detail.match(/explore\.qore\.network\/tx\/([0-9A-Za-z]+)/)?.[1];
  if (hash) audit(hash, t.name, r.status);
}
console.log(lines.join("\n"));
if (reportFile) writeFileSync(reportFile, lines.join("\n") + "\n");
