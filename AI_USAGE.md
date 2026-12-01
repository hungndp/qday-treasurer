# AI Usage

This project was built AI-natively: an AI agent (**Muse**, Meta's agent) was the
primary builder, working under the direction of the human entrant, Hung
(GitHub `hungndp`). This file documents that workflow for the Build Before
Q-Day **Best AI-Native Build** award — what the AI generated, what the human
did, and where the boundary between them was drawn.

## Workflow

1. The human registered for the fest and made the entry decisions: level
   **Advanced**, category **Post-Quantum AI Agents** (Track A), solo entry.
2. The AI read the fest rules, prizes and QoreChain documentation, surveyed
   the official workshop examples, and wrote the build plan
   (concept → category-requirement mapping, demo shot list, schedule).
3. The AI implemented the project on the QoreChain Diana testnet: it created
   throwaway testnet accounts locally, registered the ML-DSA-87 keys, ran the
   stock agent demo end-to-end, then designed and built the original layers
   (task-envelope protocol, treasurer loop, audit reporting), generated the
   `create-qorechain-dapp` scaffold, and wrote the documentation.
4. The human reviewed progress at each stage, approved the direction, and
   performed the one step that required his signed-in session: claiming the
   testnet faucet (100 QOR) to the build's owner account.
5. Final submission decisions — what ships, when, and under which award
   options — are the human's.

## Generated vs human — the split

| | AI-generated | Human |
|---|---|---|
| Strategy | Build plan, requirement mapping, risk list | Category/level choice, go/no-go decisions |
| Code | Task-envelope protocol (`envelope.mjs`, `treasurer.mjs`), agent-loop wiring, audit reporting, demo scripts | — |
| Kit usage | Ran `create-qorechain-dapp` (hardhat template) into `apps/web/`, adapted the workshop kits | — |
| Chain activity | All testnet transactions from the throwaway build accounts (registrations, link, payments, refusals, revoke) | Faucet claim to the owner account |
| Accounts & keys | Created the throwaway owner / agent / gas accounts on the build machine | Registered his own QoreX / GitHub / X accounts; his keys never left his device |
| Docs & media | README, DEMO-LOG, ENVELOPE-RUN, this file, demo shot list | Review; featured image approval |
| Money safety | Operated testnet-only, no-value funds throughout | Set the rule: testnet only, no real funds, no exceptions |

## Tools used

- **Muse** (Meta) — the AI agent that planned, coded, ran and documented the build.
- Node.js 24, `@qorechain/sdk` 0.14, `@qorechain/mcp` / `qore-cli` (audit checks).
- `create-qorechain-dapp` 0.14.0 (hardhat template) for `apps/web/`.
- Hardhat 3 + viem (scaffold), git / GitHub for publication.

## Key handling

The AI never held, and was never given, the human's wallet keys, QoreX recovery
phrase, or any mainnet credential. Every account the build signs with is a
testnet-only throwaway generated on the build machine and stored outside this
repository (`~/.config/qday/`, mode 600). The registrant addresses listed in
the README are public addresses from the fest registration; the build does not
control them.
