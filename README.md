# QDay Treasurer

An autonomous treasury agent for **QoreChain** whose spending limits are enforced by
the chain itself — not by the agent's code.

Built for **Build Before Q-Day** (QoreChain Developer Fest), category
**Post-Quantum AI Agents**, level Advanced / Track A.

> Q-Day is the day a quantum computer breaks classical ECDSA keys. QDay Treasurer is a
> bill-paying / DCA agent designed to survive it: its owner holds a hybrid
> secp256k1 + ML-DSA-87 (FIPS 204) account, and the agent can only ever spend inside
> rules written on chain — per-payment cap, daily cap, expiry, allowlisted targets —
> under a key the owner can revoke with one transaction.

## What it does

- **Owner-signed task envelopes.** Work reaches the agent only as a signed message
  (authenticated messaging). Unsigned or tampered instructions are rejected.
- **Chain-enforced limits.** The agent's ed25519 key is linked to the owner's account
  as an on-chain authenticator: send-only, per-transaction cap, daily cap, expiry.
  The agent code contains no limit checks — over-limit payments are refused by the chain.
- **Scoped EVM window.** For its EVM leg the agent acts inside a short, budgeted
  authorisation window (blocks / tx count / value) that only a hybrid-signed
  transaction can open. A leaked classical key cannot open one.
- **Self-audit.** After every action the agent asks the chain (via `@qorechain/mcp` /
  `qore-cli`) how the transaction was protected and appends the verdict
  (`tier: pqc`, `verified: true`) to an audit log.
- **Instant revoke.** One owner transaction unbinds the agent key; every later
  payment is refused by the chain.

## Layout

- `agent/` — the agent (Node.js, `@qorechain/sdk`), extended from the QoreChain
  workshop kit (see Credits).
- `apps/web/` — a `create-qorechain-dapp` generated app (kit-usage proof), wired to
  the same window flow. *(scaffolded during the build)*
- `AI_USAGE.md` — how AI was used to build this project (Best AI-Native Build award).

## Testnet

QoreChain Diana testnet — Cosmos chain id `qorechain-diana`, EVM chain id `9800`.
REST `https://api-testnet.qore.host` · EVM JSON-RPC `https://evm-testnet.qore.host` ·
Explorer https://explore.qore.network (switch to Testnet). Test QOR has no value.

### Testnet addresses this project uses

- Registrant (QoreX, from the fest registration): `qor1z4lufwq3xwchltvcfg2rhn3gkvef5agp0c6075` / `0x157fc4b81133b17fad984a143bce28b3329a7501`
- Agent owner / agent / gas / deploy addresses: *(added from the build runs and on the project page)*

## Run it

See `agent/` — `node agent.mjs init`, `owner-init`, `register`, `link`, `run`, `revoke`.
Full walkthrough lands with the build.

## Credits

This project builds on the official QoreChain **Build Before Q-Day** workshop kits
(Apache-2.0), https://github.com/qorechain/build-before-qday — in particular
`workshop-2/02-pq-agent` (authenticator-limited agent), `workshop-2/03-mcp`
(read-only chain questions) and the scoped-window flow from `workshop-2/01-qday-vault`
/ `workshop-1/01-qday-counter`. The task-envelope protocol, agent loop, EVM-leg
wiring, audit reporting, docs and demo are original work for this fest.

## Licence

MIT — see `LICENSE`.
