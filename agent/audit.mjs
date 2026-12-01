// audit.mjs - ask the chain what it thinks of a transaction or account,
// and append the verdict to ../AUDIT-LOG.md.
//
//   node audit.mjs [--section "Title"] [--note "text"] <target...>
//
// Each target is a native tx hash, an EVM (0x) tx hash, or an address. The
// verdict comes from the fest's own read-only tooling - `qore-cli pq status`
// (@qorechain/qore-cli, the terminal twin of the @qorechain/mcp server from
// workshop-2/03-mcp): signature tier, whether the chain verified the hybrid
// signature, and for accounts the ML-DSA-87 key status and EVM window state.
// The tool never signs and never broadcasts; this script only records what
// it answers. treasurer.mjs calls this after every payment it makes.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url));
export const AUDIT_FILE = join(HERE, "..", "AUDIT-LOG.md");

const HEADER = `# Audit log - every action, checked with \`pq status\`

Generated from real runs by \`agent/audit.mjs\`, which asks the chain - via
the fest's \`@qorechain/qore-cli\` (terminal twin of the \`@qorechain/mcp\`
server, workshop-2/03-mcp) - what signature tier each transaction carries
and whether the chain verified it. Read-only: the tool never signs, never
broadcasts.

How to read the tiers:

- **Native transactions** are expected at \`tier: pqc\`, \`verified: true\` -
  hybrid secp256k1 + ML-DSA-87, checked by the chain itself. The two
  key-registration transactions are the one exception: they report
  \`tier: enrollment\`, because registering the key is the single act the
  chain accepts before a key exists.
- **EVM transactions** honestly report \`tier: classical\`,
  \`reason: evm_lane\` - the EVM lane carries no ML-DSA-87 layer. Their
  protection is the registered PQ key plus the bounded EVM window the owner
  opened from the native lane (see EVM-RUN.md).
- **A verified signature is not an executed payment.** Two entries below
  are correctly signed and were still REFUSED by the owner's on-chain
  spending rule - that refusal is the product working as designed.

`;

const TABLE_HEAD = `| Target | Kind | Tier / key status | Signature verified | Detail |\n|---|---|---|---|---|\n`;

const pick = (text, re) => text.match(re)?.[1]?.trim() ?? "-";

export async function pqStatus(target) {
  const { stdout } = await run("npx", ["-y", "@qorechain/qore-cli", "pq", "status", target], { timeout: 120000 });
  const kind = pick(stdout, /^kind: (.+)$/m);
  if (kind === "address") {
    const registered = pick(stdout, /^\s*registered: (.+)$/m);
    const proven = pick(stdout, /^\s*possession_proven: (.+)$/m);
    const win = stdout.match(/evm_window:\n((?:\s+.+\n?)+)/);
    let detail = "no EVM window";
    if (win && /found: true/.test(win[1])) {
      detail = `EVM window live: ${pick(win[1], /remaining_txs: (.+)$/m)} tx(s) and ${pick(win[1], /remaining_value_uqor: (.+)$/m)} uqor left`;
    }
    return { kind, tier: registered === "true" ? "ML-DSA-87 registered" : "no PQ key", verified: proven, detail };
  }
  const tier = pick(stdout, /^\s*tier: (.+)$/m);
  const verified = pick(stdout, /^\s*verified: (.+)$/m);
  const reason = pick(stdout, /^\s*reason: (.+)$/m);
  const height = pick(stdout, /^\s*height: (.+)$/m);
  const detail = `height ${height}` + (reason !== "-" ? `, reason: ${reason}` : "");
  return { kind: "transaction", tier, verified, detail };
}

export async function auditTargets(targets, { section, note } = {}) {
  if (!existsSync(AUDIT_FILE)) writeFileSync(AUDIT_FILE, HEADER);
  let out = "";
  if (section) out += `\n## ${section}\n\n${TABLE_HEAD}`;
  for (const t of targets) {
    const v = await pqStatus(t);
    const detail = note ? `${v.detail} - ${note}` : v.detail;
    out += `| \`${t}\` | ${v.kind} | ${v.tier} | ${v.verified} | ${detail} |\n`;
    console.log(`audit: ${t} -> tier ${v.tier}, verified ${v.verified}`);
  }
  appendFileSync(AUDIT_FILE, out);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opts = {};
  const targets = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--section") opts.section = args[++i];
    else if (args[i] === "--note") opts.note = args[++i];
    else targets.push(args[i]);
  }
  if (!targets.length && !opts.section) { console.log('usage: node audit.mjs [--section "Title"] [--note "text"] <target...>'); process.exit(1); }
  auditTargets(targets, opts).catch((e) => { console.error(`error: ${e?.message ?? e}`); process.exitCode = 1; });
}
