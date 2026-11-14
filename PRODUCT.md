# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js 15 (App Router) + wagmi + viem + RainbowKit. Contract: Solidity (`contracts/src/SlowBlockCover.sol`), Hardhat deploy, Foundry tests. No database, no third-party services. Chain data is read straight from the QMS RPC in the browser. Deploy target: Vercel.

## Users

Primary: QMS Builder Program reviewers evaluating a demo. They need to understand the idea in about a minute and run the whole flow with one wallet on QMS testnet.
Secondary: QMS testnet users who complain about slow transactions, and bots or traders who care about block timing. The contract owner, who funds the pot.

## Product Purpose

QMS Pulse watches how evenly the QMS chain produces blocks, and sells cover against stalls, like flight-delay insurance for a blockchain. A buyer pays 0.1 to 1 USDC for a window (1h or 6h). If two consecutive blocks inside the window are further apart than the market threshold, the ticket pays double what was paid. Anyone can prove a stall by submitting the two block headers; the contract checks them against on-chain block hashes. A pot funded by the owner and by buyers backs the payouts. Success: a reviewer sees real chain data, buys a policy, and claims a payout with one wallet.

## Positioning

The only product that turns "the chain feels slow" into a measured number and a payout that needs no oracle and no human judge: the proof is the chain's own block headers.

## Operating Context

QMS testnet, chain ID 19480, RPC https://rpc.testnet.qms.finance (browser-callable). Block time is probabilistic: mean 11.6s, p99 about 35s, rare gaps above 60s (2 in the last 26h). Gas in QMS from the faucet at https://faucet.testnet.qms.finance; cover uses pUSDC, the app's own free test token (6 decimals, anyone can claim 10 with one button in the app), not the USDC listed on QWAP. No `finalized` tag: wait for 2 block confirmations. The chain resets in early December 2026, so contracts will be redeployed.

## Capabilities and Constraints

- Markets (owner-created): threshold and duration only (max 6h). Planned: 60s/1h, 60s/6h, and a demo market at 40s/1h.
- Buy cover: choose an amount from 0.1 to 1 USDC; approve USDC first, then buy. If any two blocks inside the window are further apart than the threshold, the ticket pays double what was paid. Cover starts 3 blocks after purchase.
- The contract holds a pot: USDC the owner sent in plus buyers' payments. New cover is only sold while all possible payouts stay within the pot. The owner can withdraw only what live tickets do not need. There is no liquidity-provider pool or page.
- Claim: needs headers of blocks N and N+1 (rebuilt in the browser, hash-checked). Anyone can submit; the payout goes to the ticket holder. Proof window is about 8191 blocks (about 26h).
- Everything works with a single wallet: fund the pot, buy cover, claim.
- Honest limits to state in the UI: block timestamps are set by the block producer (QMS runs all miners today), the demo market is for testing, testnet funds only.

## Brand Commitments

English UI. No em dashes anywhere in copy. Numbers are shown plainly with units (seconds, USDC, percent), never rounded in the product's favor.

## Evidence on Hand

Real data only: 20,000 recent blocks analysed (gap distribution, rare stalls), two real stalls on chain (69s at block 323910, 61s at block 323044), 33 passing contract tests built on real QMS headers. No users, testimonials or claimed adoption exist; do not fabricate any.

## Product Principles

- Show the measurement before the product: the live chain data is the hook and the proof.
- One wallet, one minute: a reviewer is never blocked by needing a second party.
- Prerequisites first: connect, correct network, approve, then the main action. Every step shows where the user is.
- Be straight about risk: price, payout, capacity and the trust limits are visible, not hidden.
