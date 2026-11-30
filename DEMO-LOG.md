# Demo log — QDay Treasurer stock-agent run

First end-to-end run of the workshop-2/02-pq-agent base on the QoreChain Diana
testnet, executed 2026-11-30 ~19:59–20:03 Bangkok from the build VM.
All transactions are on the public testnet; explorer links are
https://explore.qore.network/tx/<hash>.

## Accounts (throwaway build accounts, keys in ~/.config/qday, never in this repo)

- Owner: `qor1vm6rj0r95c3udqj7sl6ccvjgd5px4mhhp96tnj` — funded 100 QOR from the fest faucet (claim by Hung)
- Gas wallet: `qor1vtyxpjglzjezcckm85fg35qg5p8nr98k0puh69` — funded 5 QOR from the owner
- Agent key: ed25519 `ab1ded40497a73bd…` — holds nothing

## Setup transactions

| Step | Tx hash | Note |
|---|---|---|
| Register owner ML-DSA-87 key | `3854372910D5653D49FFF6FFF26B080D33FBF5721323DC63C080CE9364BD6966` | first owner tx, classical signing mode |
| Fund gas wallet (5 QOR) | `ADCD4B64BB6D807330B3EC112621C7711512DEA414812360C6E76238CE18BEAB` | owner → gas, hybrid signed |
| Register gas ML-DSA-87 key | `C49489F7D8C8CA95254A0D075F216DC4607B8C0E99DC9DEF8624B7544BB885F5` | |
| Link agent (per-tx 1 QOR, daily 3 QOR, 24 h) | `A6A1F8B3FC77D8CAB22BBF447059936DCEBEAD22FD4326E84D1F3B58C5808C32` | `pqc_hybrid_verify: verified` |

`rules` read back from chain state after linking: rule "agent" on — per payment
1 QOR, per day 3 QOR, denoms uqor; agent key linked, may: send, expires
2026-12-01T12:59Z.

## Bill run (`node agent.mjs run bills.json`) — 3 paid, 2 refused by the chain

| Bill | Amount | Result | Tx hash |
|---|---|---|---|
| Server hosting | 0.8 QOR | PAID, hybrid verified | `C118B455B8DC9491C1673898876A928E18A683AC1AE2B5E41B31F264B757D7EB` |
| Domain renewal | 0.5 QOR | PAID, hybrid verified | `584C18EF4A772A2DD0399D52628C21664C4CD640BB217F4BCB49E6ECFFD35305` |
| Invoice from an unknown sender | 5 QOR | REFUSED BY THE CHAIN — per-tx limit 1000000uqor exceeded (attempted 5000000) | `7A5855BE52F82DFFC1ED64245932CFC0204901935729B05675292A6CD13CCC34` |
| API credits | 1 QOR | PAID, hybrid verified | `00C09D0DE86BDD7E5920C93B76E240C69BFAE0291B8AE34C3199279D7D7DF3CC` |
| Monitoring | 0.9 QOR | REFUSED BY THE CHAIN — daily limit 3000000uqor exceeded: spent 2300000, remaining 700000, attempted 900000 | `963D278BD25D32E3F7211661365596AF2ECEB5CD38549C83F3B190A3160F73AA` |

## Revoke scene

| Step | Tx hash | Note |
|---|---|---|
| Owner revokes the agent | `954170FF52770EEEBF0CC611C88F88F097406526E8500567B07CE39A351E11CF` | |
| Post-revoke payment attempt (0.1 QOR) | — (rejected at simulation) | REFUSED BY THE CHAIN: "linked key is unbound or revoked: authenticator not permitted for this action" |

Final `rules`: agent key REVOKED, payments made: 5. Owner balance after the run:
92.28 QOR.

## What this proves

The agent's code contains no limit checks. Every refusal above was issued by
the chain itself against the spending rule the owner wrote on chain — the
agent literally cannot overspend, pay after expiry, or pay after revocation.
