# QMS Pulse

**Delay cover for the QMS chain.** A live block-timing dashboard, plus on-chain cover that pays double when two blocks stall. The proof is the chain's own block headers: no oracle, no judge.

Built for the QMS Builder Program. Live on **QMS testnet (chain ID 19480)**.

| | |
|---|---|
| Cover contract | `0x146211243f6381565b6c57dA9dD03a547295BA3A` |
| Test token (pUSDC) | `0x20C623ae1dA4C32d096443097A6d523c1B2caf60` |
| Demo video | [`video/qms-pulse-demo.mp4`](video/qms-pulse-demo.mp4) (script in [`video/script.md`](video/script.md)) |

## The problem

QMS makes a block about every 12 seconds, but not evenly. Measured over 20,000 recent testnet blocks: mean gap 11.6 s, 99th percentile about 35 s, and rare stalls above 60 s (7 in about 64 hours). When two blocks are far apart, everything on the chain waits.

## What it does

- **Dashboard.** How long ago the last block arrived, a time-distance chart (a healthy chain climbs in a straight line, a flat red run is a stall), a gap-per-block strip, every stall above 40 or 60 seconds, and how often a 1 hour cover would have paid. All read straight from the QMS RPC in the browser.
- **Cover.** Pay 0.1 to 1 pUSDC for 1 or 6 hours. If two consecutive blocks inside the window are further apart than the market threshold, the ticket pays **double** what was paid. Cover starts 3 blocks after purchase.
- **Tickets.** Each policy is a numbered ticket stamped VALID, CLAIM NOW, PAID or EXPIRED. The app finds a qualifying stall by itself and builds the proof for you.
- **One wallet is enough.** A free test token (pUSDC) has a faucet button in the app, so a reviewer needs no swap and no second account.

Markets deployed: stall above 60 s for 1 h, stall above 60 s for 6 h, and a 40 s demo market for 1 h.

## How a claim is proven

Anyone calls `claim(id, headerN, headerN1)` with the RLP block headers of two consecutive blocks N and N+1. The contract:

1. parses `parentHash`, `number` and `timestamp` from both headers;
2. checks `keccak256(headerN) == parentHash(headerN1)` and that the block numbers are consecutive;
3. checks `keccak256(headerN1)` against the canonical block hash: `BLOCKHASH` for the last 256 blocks, otherwise the EIP-2935 history contract (about 8,191 blocks, roughly 26 hours);
4. requires the stall to start after the cover began (block number) and before it ended (timestamp), and the gap to exceed the market threshold;
5. pays the ticket holder once.

The browser rebuilds each header from `eth_getBlockByNumber` and checks its hash before sending, so a bad proof never costs gas.

## Solvency rules

- Buying is only allowed while all possible payouts stay within the contract's balance, so every live ticket can always be paid at once.
- The owner funds the pot by sending tokens to the contract, and can withdraw only what live tickets do not need.
- Amounts are small by design (0.1 to 1 per ticket) because it is a testnet prototype.

## Trust limits (read before relying on it)

- **Block timestamps are written by the block producer**, and the QMS team runs all miners on the testnet today. A producer can bend a timestamp by roughly 15 seconds, and could also stall blocks on purpose. That is why the main markets pay only above 60 seconds, far past that skew. Inviting the chain operator to fund the pot would turn the product into a public uptime commitment.
- Doubling the payout is a fair deal only when stalls are common: the 60 s markets rarely pay (about 9 percent of hours), the 40 s demo market pays often.
- The test token is free and unlimited on purpose. It is not USDC and has no value.
- Redeployed on QMS Testnet 2 (6 Dec 2026). The demo video shows the Testnet 1 contract (0x5Df8...Adc7).

## Repository layout

```
contracts/   Solidity (Hardhat to deploy, Foundry to test)
  src/SlowBlockCover.sol   the cover contract
  src/TestUSDC.sol         free test token with a faucet
  test/                    Foundry tests, including real QMS block headers
  scripts/                 deploy, local replica chain, stall trigger, real-chain claim
web/         Next.js 15, wagmi, viem, RainbowKit
  lib/pulse.ts             block timing data and statistics
  lib/header.ts            rebuilds block headers for proofs
  e2e/                     Playwright tests
  scripts/                 data verification and demo recording
video/       demo video and narration script
PRODUCT.md   product record   CHECKPOINTS.md   build log and decisions
```

## Run it

Requirements: Node 20+, [Foundry](https://book.getfoundry.sh), a browser wallet.

```bash
# Web app against QMS testnet
cd web
npm install
echo "NEXT_PUBLIC_COVER_ADDRESS=0x146211243f6381565b6c57dA9dD03a547295BA3A" > .env.local
echo "NEXT_PUBLIC_USDC_ADDRESS=0x20C623ae1dA4C32d096443097A6d523c1B2caf60" >> .env.local
npm run dev            # http://localhost:3000
```

Get QMS for gas from the [QMS faucet](https://faucet.testnet.qms.finance), connect to QMS testnet (RPC `https://rpc.testnet.qms.finance`, chain ID 19480, symbol QMS), then press **Get 10 test USDC** in the cover desk.

```bash
# Contract tests
cd contracts && npm install && forge test

# Full end-to-end tests on a local replica chain (a stall can be triggered on demand)
cd contracts
LOCAL_BACK_HOURS=3 npx hardhat node                                            # terminal 1
npx hardhat run scripts/seed-local.js --network localhost                      # terminal 2, writes web/.env.local
npx hardhat run scripts/miner-local.js --network localhost                      # terminal 3
cd ../web && npm run e2e
```

Deploying your own copy needs a funded key in a root `.env` file (`PRIVATE_KEY=...`, never committed):

```bash
cd contracts
ACTION=check npx hardhat run scripts/deploy.js --network qmsTestnet   # read-only preview
npx hardhat run scripts/deploy.js --network qmsTestnet
```

## Test status

- Foundry: 38 tests pass (33 for the cover contract using real QMS block headers, 5 for the test token).
- Playwright: 13 end-to-end tests pass on the local replica chain (wallet connect, wrong network, rejected signature, amount limits, capacity limit, stall then claim for several tickets, a ticket bought after a stall cannot claim it, faucet for a new user, mobile layout).
- Block data is verified against real QMS blocks: `npx tsx web/scripts/verify-pulse.mts` rebuilds headers and checks their hashes.

## Known gaps

- A claim paid out on **QMS testnet itself** has not been observed yet, because a real stall above the demo threshold has to happen inside a ticket's window. The EIP-2935 path is covered in tests with real QMS headers, and the history contract is deployed on QMS testnet. A script (`contracts/scripts/real-claim.js`) buys a ticket and waits for a real stall to claim it.
- The full-flow part of the demo video was recorded on a local replica chain for that reason; the first part of the video uses live testnet data and the live contract.
- The contract has not had an external audit.

## Development note

This project was built with AI assistance (Claude Code). The design decisions, the product rules and the testing were directed and reviewed by the author.
