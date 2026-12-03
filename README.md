# QDay Treasurer

![QDay Treasurer](featured.png)

**An autonomous treasury agent on QoreChain whose spending limits are enforced by
the chain itself — not by the agent's code.**

Built for **Build Before Q-Day** (QoreChain Developer Fest), category
**Post-Quantum AI Agents**, level Advanced / Track A. All activity runs on the
QoreChain Diana testnet; test QOR has no value.

**Project page:** https://build.qorechain.io/p/qday-treasurer

## Demo

**[▶ Watch the demo video — `demo.mp4`](demo.mp4)** (74 seconds, captured from
fresh live testnet runs): PQ key registration → owner links the agent with
on-chain spending limits → a signed task envelope pays a DCA tick and a bill →
an over-limit payment and a post-revoke payment are **refused by the chain** →
the scoped EVM window leg → the MCP audit verdict (`tier: pqc`,
`verified: true`). The full written evidence for every scene is in
[Demo evidence](#demo-evidence-real-testnet-runs-2026-11-30--2026-12-01) below.

## Threat model

Q-Day is the day a cryptographically relevant quantum computer breaks classical
ECDSA/secp256k1 keys. Any agent that holds a classical key — or whose limits live
in its own code — is fully drained the moment that key leaks or the code is
tampered with. QDay Treasurer is designed to survive exactly that:

- The owner's account is **hybrid**: secp256k1 **and** ML-DSA-87 (FIPS 204). The
  chain verifies both signatures (`pqc_hybrid_verify: verified`).
- The agent never holds owner funds. It acts through an **on-chain authenticator
  link** with send-only permission, a per-payment cap, a daily cap and an expiry.
  A leaked agent key can spend at most the remaining capped budget, only until
  expiry, and the owner can **revoke it with one transaction**.
- A leaked *classical* owner key still cannot open an **EVM authorisation
  window** — opening one requires the hybrid signature.
- Work orders reach the agent only as **owner-signed task envelopes**; unsigned
  or tampered instructions are rejected before anything is broadcast.

The agent's code deliberately contains **no limit checks**. Every refusal in the
demo logs below was issued by the chain against the rules the owner wrote on
chain.

## How it works

1. **Owner links the agent** (`agent.mjs link`) — the agent's ed25519 key becomes
   an on-chain authenticator of the owner account, with the spending rules above.
2. **Owner signs a task envelope** (`envelope.mjs sign`) — a JSON task list
   (bills, a scheduled DCA) plus an allowlist of recipient addresses, signed with
   the owner's envelope key, with issue/expiry times and a nonce.
3. **Agent executes** (`treasurer.mjs run`) — it verifies the envelope
   signature, expiry and allowlist, then pays each task through the linked agent
   key. Non-allowlisted targets are rejected by policy and never broadcast;
   over-limit payments are broadcast and **refused by the chain**.
4. **Agent self-audits** — after each payment it asks the chain, via the
   `@qorechain/mcp` tools / `qore-cli pq status`, how the transaction was
   protected, and appends the verdict (`tier: pqc`, `verified: true`) to the
   audit log.
5. **EVM leg** — inside a **scoped EVM authorisation window** (blocks / tx count
   / value cap, opened by a hybrid-signed transaction) the agent performs its
   EVM action; the window's remaining budget is read back on chain.
6. **Owner revokes** (`agent.mjs revoke`) — one transaction unbinds the agent
   key; every later payment is refused by the chain.

## Architecture

Three keys, three roles — the owner (hybrid secp256k1 + ML-DSA-87) holds the
funds and writes the rules on chain; the agent (ed25519) holds nothing and can
only *ask* to spend inside those rules; a gas wallet submits the agent's
requests and pays fees. On top of that split:

- `agent/agent.mjs` — authenticator kit: link the agent key with its spending
  rules, pay, read the rules back, revoke.
- `agent/envelope.mjs` + `agent/treasurer.mjs` — the task-envelope protocol:
  the owner signs work orders; the treasurer verifies, executes and reports.
- `agent/evm-leg.mjs` + `contracts/DcaCounter.sol` — the EVM leg: one DCA tick
  inside a scoped, hybrid-opened EVM authorisation window.
- `agent/audit.mjs` — self-audit: after each payment the agent asks the chain
  (`qore-cli pq status`) how the transaction was protected and logs the verdict.

## What's novel

- **A treasury designed to survive its own key leak.** The post-quantum angle
  is not "we registered a PQ key" — it is that *every* failure mode of a
  classical agent is capped by the chain: a leaked agent key is bounded by the
  on-chain caps and expiry, a leaked classical owner key cannot open an EVM
  window (hybrid signature required), and revocation is one transaction.
- **Limits with zero limit checks in the agent.** The agent's code contains no
  spending-limit logic at all; the caps live in the on-chain authenticator
  link, so tampering with the agent cannot raise them. Every refusal in the
  demo was issued by the chain, not by `if` statements.
- **Signed work orders as the only input channel.** Instructions reach the
  agent exclusively as owner-signed task envelopes with an allowlist, nonce
  and expiry — prompt-injected or hand-edited instructions fail signature
  verification and are rejected whole.
- **An agent that audits itself against the chain.** After every action the
  agent independently fetches the chain's own post-quantum verdict and ships
  the trail ([AUDIT-LOG.md](AUDIT-LOG.md)) — the evidence in this repo is the
  agent's output, not a hand-written claim.

## Category requirements — how this entry meets them

| Requirement (Post-Quantum AI Agents) | Where it is met |
|---|---|
| **Scoped EVM window** | The EVM leg runs inside a window scoped by blocks, transaction count and value, opened only by a hybrid-signed transaction (flow from `workshop-2/01-qday-vault` / `workshop-1/01-qday-counter`; scaffold proof in [`apps/web/`](apps/web/README.md)). Run evidence: [EVM-RUN.md](EVM-RUN.md). |
| **Transaction, value, duration and target limits** | Per-payment cap, daily cap and link expiry are written on chain by the owner at link time; targets are limited by the signed envelope's allowlist. Over-limit and off-list attempts are in the demo logs — refused by the chain and by policy respectively. |
| **Smart-account spending rules** | The authenticator link *is* the smart-account rule set: send-only permission, caps, expiry, revocable. `agent.mjs rules` reads the enforced rule, spend-so-far and expiry back from chain state. |
| **Authenticated messaging** | Instructions arrive only as owner-signed task envelopes (ed25519 signature over the canonical task list, nonce + expiry). A tampered envelope fails signature verification and is rejected whole — see [ENVELOPE-RUN.md](ENVELOPE-RUN.md). Agent→chain requests are likewise signed by the linked agent key (the authenticator proof). |
| *(Bonus)* **Verifiable audit** | Every payment is followed by an MCP / `qore-cli pq status` check; verdicts are appended to [AUDIT-LOG.md](AUDIT-LOG.md). |

## Demo evidence (real testnet runs, 2026-11-30 – 2026-12-01)

- **[DEMO-LOG.md](DEMO-LOG.md)** — stock agent run end-to-end: PQ key
  registrations, agent linked (per-tx 1 QOR / daily 3 QOR / 24 h), 3 bills paid
  and hybrid-verified, a 5 QOR invoice **refused by the chain** (per-tx cap), a
  further bill **refused by the chain** (daily cap), owner revoke, and a
  post-revoke payment refused ("linked key is unbound or revoked").
- **[ENVELOPE-RUN.md](ENVELOPE-RUN.md)** — signed task-envelope run: DCA purchase
  and a hosting bill paid from a verified envelope; a task to a non-allowlisted
  vendor **rejected by policy**, never broadcast; a tampered envelope (amount
  edited after signing) rejected whole on signature failure.
- **[ENVELOPE-RUN-2.md](ENVELOPE-RUN-2.md)** — second envelope run with the MCP
  audit wired in: DCA purchase paid and its `pq status` verdict auto-appended;
  an off-allowlist invoice **rejected by policy**.
- **[EVM-RUN.md](EVM-RUN.md)** — the scoped-window EVM leg: window opened by a
  hybrid-signed transaction (600 blocks / 3 txs / 2 QOR), DcaCounter deployed
  and ticked inside the window, budget read back on chain (1 tx and
  1,820,000 uqor remaining).
- **[AUDIT-LOG.md](AUDIT-LOG.md)** — the MCP `pq status` audit trail: 19
  verdicts covering every run above (tier, verified, key status per tx).

Every transaction hash in the logs resolves on the testnet explorer:
https://explore.qore.network (switch to Testnet).

## Layout

- `agent/` — the agent (Node.js, `@qorechain/sdk`): `agent.mjs` (authenticator
  kit), `envelope.mjs` (owner-side envelope signing), `treasurer.mjs`
  (agent-side envelope verification + execution + run report), `evm-leg.mjs`
  (scoped-window EVM leg), `audit.mjs` (MCP / `qore-cli pq status` self-audit).
- `contracts/` — `DcaCounter.sol`, the DCA ledger contract the EVM leg ticks,
  with its compiled artifact (`DcaCounter.json`, built by `agent/compile.mjs`).
- `demo.mp4` — the 74-second demo video (see [Demo](#demo)).
- `apps/web/` — a genuine `create-qorechain-dapp` generated app (kit-usage
  proof), lightly branded; its window flow is the same one the agent's EVM leg
  uses. See [apps/web/README.md](apps/web/README.md).
- `DEMO-LOG.md`, `ENVELOPE-RUN.md` — evidence from the live runs above.
- `AI_USAGE.md` — how AI was used to build this project (Best AI-Native Build).

## Run it

Throwaway testnet accounts live outside the repo (`~/.config/qday/`, mode 600).
Never commit keys or `.env` files.

```sh
cd agent && npm install

# 1. Create accounts and register the post-quantum keys (once each)
node agent.mjs init            # agent keypair (ed25519, holds nothing)
node agent.mjs owner-init      # owner + gas wallet
node agent.mjs whoami          # addresses of owner, agent and gas wallet
node agent.mjs register owner  # register the owner's ML-DSA-87 key
node agent.mjs register gas    # register the gas wallet's ML-DSA-87 key

# 2. Owner links the agent with on-chain spending rules
node agent.mjs link 1 3 24     # per-tx 1 QOR, daily 3 QOR, expires in 24 h
node agent.mjs rules           # read the enforced rules back from chain state

# 3a. Stock bill run
node agent.mjs run bills.json
node agent.mjs pay <to> <QOR> [memo]   # or a single payment

# 3b. Signed task-envelope run (owner signs, agent verifies + executes)
node envelope.mjs init                       # once: owner envelope key
node envelope.mjs sign tasks.json envelope.json
node treasurer.mjs run envelope.json REPORT.md

# 4. Owner revokes the agent — all later payments are refused by the chain
node agent.mjs revoke
node agent.mjs balance
```

## Testnet

QoreChain Diana — Cosmos chain id `qorechain-diana`, EVM chain id `9800`.
REST `https://api-testnet.qore.host` · RPC `https://rpc-testnet.qore.host` ·
EVM JSON-RPC `https://evm-testnet.qore.host` · Explorer
https://explore.qore.network (switch to Testnet).

### Testnet addresses this project uses

Registrant (from the fest registration, held in QoreX on the entrant's device —
the build never touches these keys):

- Native: `qor1z4lufwq3xwchltvcfg2rhn3gkvef5agp0c6075`
- EVM: `0x157fc4b81133b17fad984a143bce28b3329a7501`

Build accounts (throwaway testnet accounts created locally for this project;
keys stay in `~/.config/qday/` on the build machine, never in this repo):

- Owner: `qor1vm6rj0r95c3udqj7sl6ccvjgd5px4mhhp96tnj`
- Gas wallet: `qor1vtyxpjglzjezcckm85fg35qg5p8nr98k0puh69`
- Agent key: ed25519 public key `ab1ded40497a73bd…` (holds no funds)

## Credits

This project builds on the official QoreChain **Build Before Q-Day** workshop
kits, released under **Apache-2.0** —
https://github.com/qorechain/build-before-qday:

- **`workshop-2/02-pq-agent`** — primary base: the authenticator-linked agent
  (owner / agent / gas roles, chain-enforced spending rules, `pay` / `run` /
  `rules` / `revoke`).
- **`workshop-2/03-mcp`** — audit layer: the `@qorechain/mcp` server and
  `qore-cli pq status` the agent uses to verify its own transactions.
- **`workshop-2/01-qday-vault`** and **`workshop-1/01-qday-counter`** — the
  scoped EVM window flow and the `create-qorechain-dapp` scaffold reproduced in
  `apps/web/`.

Original work for this fest: the task-envelope protocol (signed instructions,
allowlist policy, tamper rejection), the treasurer agent loop and run reports,
the EVM-leg wiring, the demo scenario, documentation and `AI_USAGE.md`.

## Licence

MIT — see [LICENSE](LICENSE).
