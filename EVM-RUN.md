# EVM leg — scoped window + one agent action

The QDay Treasurer's second leg, executed 2026-12-01 ~21:15 Bangkok from the
build VM (`node agent/evm-leg.mjs run`). All transactions are on the public
Diana testnet; explorer links are https://explore.qore.network/tx/<hash>
(switch the explorer to Testnet for the 0x transactions).

## Why this leg exists

On QoreChain an EVM transaction is admitted only from an account that has a
registered ML-DSA-87 key **and** a live authorisation window. The window is
opened by a native-lane message signed **hybrid** (secp256k1 + ML-DSA-87) —
a leaked classical key alone can never open one. That is the Q-Day threat
model in one scene: steal the EVM key, and you still cannot spend, because
you cannot open a window. The window is the EVM lane's spending rule —
blocks / transaction count / value cap, enforced by the chain.

## Accounts

- Owner (native): `qor1vm6rj0r95c3udqj7sl6ccvjgd5px4mhhp96tnj` — ML-DSA-87 key registered (see DEMO-LOG.md)
- Owner (EVM): `0x66F4393c65a623c6825E87f58c32486d026aEeF7` — the same unified account; balance 91.16 QOR on both lanes
- The agent's EVM action runs under the owner's window: the window, not the
  agent's code, is what bounds it.

## The run

| Step | Tx hash | Note |
|---|---|---|
| Open scoped EVM window (600 blocks / 3 txs / 2,000,000 uqor cap) | `49CA26DE02775D1482B75495E721B7E669FF7A2564842FECF3F2E4DDE6CBA180` | native tx, `pqc_hybrid_verify: verified` |
| Deploy DcaCounter | `0xda5d5b8a8fc600b63ef7367f1aadd1a9de5a0da27c6b86b971a3103bc6c6d761` | block 11091672, contract `0xff6796eee9fb72be4083dd242e9bd84231f1a051` |
| Agent action: `recordDca(400000)` — one DCA tick of 0.4 QOR | `0xb79fc34a6d4d36221f315215c88e3ae9e633beef0a12a0e11ed5be0ae1c6a14a` | block 11091673 |

Window read back from chain state (`evmWindowStatus`, REST):

- **After opening:** live — 599 blocks left, 3 txs left, 2,000,000 uqor left, expiry height 11092269
- **After the two EVM transactions:** 596 blocks left, **1 tx left, 1,820,000 uqor left**
  (used 2/3 txs, 180,000 uqor — exactly the two transactions' declared
  gas-limit × fee-cap reservations: 150,000 deploy + 30,000 tick)

Contract read-back: `ticks` 0 → **1**, `totalUqor` **400,000** — the tick is
recorded on chain, inside the window, and the window's remaining budget is
verifiable by anyone.

## What this proves

- Window opening is a post-quantum act: the open transaction carries the
  chain's `pqc_hybrid_verify: verified` verdict.
- The EVM lane spends only inside owner-set bounds. When the window's blocks,
  transactions or value run out, the lane refuses further transactions until
  the owner — hybrid signature in hand — opens a new one.
- EVM transactions themselves are classical (the audit log says so honestly:
  `tier: classical, reason: evm_lane`). Their protection is the window plus
  the registered PQ key behind it — that layering is the design, not a gap.

Machine-readable run record: `agent/evm-run-result.json`.
Contract: `contracts/DcaCounter.sol` (compiled artifact `contracts/DcaCounter.json`).

## Second run — recorded for the demo video (2026-12-01 ~21:21 Bangkok)

The leg was run end-to-end a second time while recording `demo.mp4`, with
identical parameters and outcome:

- Window open tx `8841C94A376686401873DF33E236C98B1C8EB95B877923FB29AB38E5215AA34C`
  — `pqc_hybrid_verify: verified`; 600 blocks / 3 txs / 2,000,000 uqor.
- DcaCounter deployed: tx `0xe44fcf1568b8618f9f873260837b4d881b0034532daa322dcacc75e3c843c43d`,
  contract `0x15886022be08578de70dcd80711d7e6b5528ee25`.
- Agent tick `recordDca(400000)`: tx `0x63d16008d2a0d43b9cbef5581084a644826936620a7afa0a120aec7b8fb955c9`,
  ticks 0 → 1, totalUqor 400,000.
- Window read-back: 1 tx and 1,820,000 uqor remaining (same 180,000 uqor
  reservation pattern as the first run).

`agent/evm-run-result.json` now holds this second run's record.
