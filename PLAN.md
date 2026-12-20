# Airlock build plan

Deadline: **29 Dec 2026, 20:00 UTC**. Judging: working product 30, innovation 25, market fit 25, code quality 20. Judges clone and run the repo, and only what they can confirm counts.

## Day by day

| Day | Date | Work | Done when |
|---|---|---|---|
| 1 | 20 Dec | Soroban contract + 15 tests | `cargo test` passes ✅ |
| 1 | 20 Dec | Install tools, run `scripts/deploy.sh` on testnet | Contract ID and tx hashes in README ✅ |
| 2 | 21 Dec | Web app: connect wallet, turn on Airlock, send screen | A payment sent from the browser waits |
| 3 | 22 Dec | Web app: waiting list with big Cancel, panic button, guardian page (Approve / Cancel) | Friend cancels from their own browser ✅ |
| 4 | 23 Dec | Risk check: brand-new account, look-alike address, amount far above usual, many small payments in a row; plain-language verdict | Look-alike address is blocked in the demo ✅ |
| 5 | 24 Dec | Telegram guardian bot + keeper that releases finished payments | Friend gets a Telegram alert with Approve / Cancel links |
| 6 | 25 Dec | Modes (Parent, Business, Trader), amounts shown in local currency (display only), mobile + high-contrast check | One tap picks sensible rules |
| 7 | 26 Dec | Deploy web app (Vercel), README with real tx hashes, honest limits | A stranger can use the live link |
| 8 | 27 Dec | Demo video (optional but helps), DoraHacks submission draft | Submission saved |
| 9 | 28 Dec | Buffer: fix bugs, submit | Submitted a day early |

## Cut list (only if ahead of schedule)

- Receiver proof: a 6-digit code the receiver shares out-of-band, so a typo'd address can never collect.
- Plug-in package so other Stellar apps can use Airlock.

Not doing: AI-agent mode, passkey accounts (crowded tracks this hackathon).
