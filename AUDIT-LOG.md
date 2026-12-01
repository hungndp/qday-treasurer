# Audit log - every action, checked with `pq status`

Generated from real runs by `agent/audit.mjs`, which asks the chain - via
the fest's `@qorechain/qore-cli` (terminal twin of the `@qorechain/mcp`
server, workshop-2/03-mcp) - what signature tier each transaction carries
and whether the chain verified it. Read-only: the tool never signs, never
broadcasts.

How to read the tiers:

- **Native transactions** are expected at `tier: pqc`, `verified: true` -
  hybrid secp256k1 + ML-DSA-87, checked by the chain itself. The two
  key-registration transactions are the one exception: they report
  `tier: enrollment`, because registering the key is the single act the
  chain accepts before a key exists.
- **EVM transactions** honestly report `tier: classical`,
  `reason: evm_lane` - the EVM lane carries no ML-DSA-87 layer. Their
  protection is the registered PQ key plus the bounded EVM window the owner
  opened from the native lane (see EVM-RUN.md).
- **A verified signature is not an executed payment.** Two entries below
  are correctly signed and were still REFUSED by the owner's on-chain
  spending rule - that refusal is the product working as designed.


## Native lane - setup (2026-11-30, DEMO-LOG.md)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `3854372910D5653D49FFF6FFF26B080D33FBF5721323DC63C080CE9364BD6966` | transaction | enrollment | - | height 11029438, reason: missing - register owner ML-DSA-87 key (the one classical-signed tx) |
| `ADCD4B64BB6D807330B3EC112621C7711512DEA414812360C6E76238CE18BEAB` | transaction | pqc | true | height 11029451 - owner funds the gas wallet, 5 QOR |
| `C49489F7D8C8CA95254A0D075F216DC4607B8C0E99DC9DEF8624B7544BB885F5` | transaction | enrollment | - | height 11029457, reason: missing - register gas wallet ML-DSA-87 key |
| `A6A1F8B3FC77D8CAB22BBF447059936DCEBEAD22FD4326E84D1F3B58C5808C32` | transaction | pqc | true | height 11029462 - owner links agent: per-tx 1 QOR, daily 3 QOR, 24 h |

## Native lane - bill run (2026-11-30, DEMO-LOG.md)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `C118B455B8DC9491C1673898876A928E18A683AC1AE2B5E41B31F264B757D7EB` | transaction | pqc | true | height 11029471 - PAID - Server hosting, 0.8 QOR |
| `584C18EF4A772A2DD0399D52628C21664C4CD640BB217F4BCB49E6ECFFD35305` | transaction | pqc | true | height 11029473 - PAID - Domain renewal, 0.5 QOR |
| `7A5855BE52F82DFFC1ED64245932CFC0204901935729B05675292A6CD13CCC34` | transaction | pqc | true | height 11029476 - REFUSED BY THE CHAIN - per-tx limit: 5 QOR attempted, cap 1 QOR |
| `00C09D0DE86BDD7E5920C93B76E240C69BFAE0291B8AE34C3199279D7D7DF3CC` | transaction | pqc | true | height 11029479 - PAID - API credits, 1 QOR |
| `963D278BD25D32E3F7211661365596AF2ECEB5CD38549C83F3B190A3160F73AA` | transaction | pqc | true | height 11029481 - REFUSED BY THE CHAIN - daily limit: 0.9 QOR attempted, 0.7 QOR left |

## Native lane - revoke (2026-11-30, DEMO-LOG.md)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `954170FF52770EEEBF0CC611C88F88F097406526E8500567B07CE39A351E11CF` | transaction | pqc | true | height 11029488 - owner revokes the agent; the post-revoke payment attempt was rejected at simulation and has no hash |

## Envelope run (2026-11-30, ENVELOPE-RUN.md)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `24DCCB8B00CDE1328FC06EB6286D72FAB6148134874F46C25BBED606E86C814B` | transaction | pqc | true | height 11029545 - PAID - DCA purchase, 0.4 QOR (owner-signed envelope) |
| `6768B4AF8A202C3678315488F5079A260EBAE797D73B74B005E3112E0EBED074` | transaction | pqc | true | height 11029549 - PAID - Server hosting (December), 0.6 QOR (owner-signed envelope) |

## EVM leg (2026-12-01, EVM-RUN.md)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `49CA26DE02775D1482B75495E721B7E669FF7A2564842FECF3F2E4DDE6CBA180` | transaction | pqc | true | height 11091669 - open scoped EVM window: 600 blocks / 3 txs / 2 QOR cap |
| `0xda5d5b8a8fc600b63ef7367f1aadd1a9de5a0da27c6b86b971a3103bc6c6d761` | transaction | classical | - | height 11091672, reason: evm_lane - deploy DcaCounter inside the window |
| `0xb79fc34a6d4d36221f315215c88e3ae9e633beef0a12a0e11ed5be0ae1c6a14a` | transaction | classical | - | height 11091673, reason: evm_lane - agent action inside the window: recordDca(400000), one 0.4 QOR DCA tick |

## Accounts (at audit time, 2026-12-01)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `qor1vm6rj0r95c3udqj7sl6ccvjgd5px4mhhp96tnj` | address | ML-DSA-87 registered | true | EVM window live: 1 tx(s) and 1820000 uqor left - owner: ML-DSA-87 key status + EVM window state |
| `qor1vtyxpjglzjezcckm85fg35qg5p8nr98k0puh69` | address | ML-DSA-87 registered | true | no EVM window - gas wallet: ML-DSA-87 key status |

## Re-link for the audited treasurer run (2026-12-01)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `9FFBAE483452E0A0BF0128B6269FEF1F420F142F9CA8DD0C1C95FC6CBBED6B13` | transaction | pqc | true | height 11091765 - owner re-links agent after the earlier link expired: per-tx 2 QOR, daily 10 QOR, 24 h |

## Treasurer run - live audit hook (2026-12-01)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `EACF613692454FF8A3FAE347DF094AFB9215D5839B50969A293D98F7D0063C9C` | transaction | pqc | true | height 11091772 - treasurer run c2c640cce5913d11: DCA purchase - PAID |

## Treasurer run - live audit hook (2026-12-01)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `4EF882F91FFA3ABE90D480E0D3AEE0AD27F42AEAF3AC219D64A615C4960DA1C7` | transaction | pqc | true | height 11091945 - treasurer run 457a5e1e713dd5b1: DCA purchase - PAID |
| `07961A2A542C5C6C15B4177DEAEBCE22267320E47260853E28A0F783D896DADF` | transaction | pqc | true | height 11091951 - treasurer run 457a5e1e713dd5b1: Server hosting (December) - PAID |

## Treasurer run - live audit hook (2026-12-01)

| Target | Kind | Tier / key status | Signature verified | Detail |
|---|---|---|---|---|
| `8685BFF7806C61E096B320A19B3332140E280EC553CE66F622DE8BD737C619C8` | transaction | pqc | true | height 11091960 - treasurer run f52d910e51ac66da: Over-limit invoice - REFUSED |
