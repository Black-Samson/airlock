# Airlock

**Crypto payments you can still take back.**

Built for [Stellar Hacks: Full Orbit](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail) (DoraHacks, December 2026). Everything in this repo was written during the hackathon.

## The problem

A crypto payment is final. One copied look-alike address, one typo, or one "bank agent" on the phone, and the money is gone, with no bank to call. Chainalysis estimates crypto scams took at least $14 billion on-chain in 2025.

Banks fight this with undo windows and delays for new payees. Airlock brings the same protection to Stellar, where stablecoin payments actually happen.

## Who it's for

Anyone sending money on Stellar, from a browser, in any country:

- a parent coached on the phone by a fake bank agent
- a business paying an invoice whose "account details have changed"
- a trader pasting an address from their history
- someone sending rent to a new landlord

## How it works

1. **Trusted contacts are paid instantly** (up to a limit you set).
2. **A first payment to a new address waits** in the Airlock contract: a short wait for small amounts, a longer one for big amounts.
3. **While it waits, you or your guardian can cancel.** The money always goes back to you, never to whoever pressed cancel.
4. **When the wait is over, anyone can release it** to the receiver, so the receiver doesn't have to do anything.
5. **Two keys = instant.** If your guardian approves, the payment goes through right away.
6. **Panic button.** One call cancels everything still waiting.
7. **Protection can't be switched off in a hurry.** Turning protection up is instant. Turning it down (raising limits, shorter waits, changing or removing the guardian, adding a contact) waits 24 hours, and the guardian can veto it. A scammer can't talk you into disabling Airlock and paying in the same call.

## Status

| Part | Status |
|---|---|
| Soroban contract (all rules above) | ✅ Done, 15 unit tests (`cargo test`) |
| Testnet deployment + demo script | ✅ Live on testnet, see [below](#testnet-deployment) |
| Web app (send, waiting list, cancel, guardian page) | ⏳ Planned |
| Risk check (new account, look-alike address, unusual amount, split payments) | ⏳ Planned |
| Telegram guardian alerts + auto-release keeper | ⏳ Planned |
| Modes: Parent / Business / Trader | ⏳ Planned |

See [PLAN.md](PLAN.md) for the schedule.

## Testnet deployment

Contract: [`CBB7VRPHSBJULAW6TP7YGJNTPEZTHVQQGREQNVNWYKVAPBRNMDPUARLD`](https://stellar.expert/explorer/testnet/contract/CBB7VRPHSBJULAW6TP7YGJNTPEZTHVQQGREQNVNWYKVAPBRNMDPUARLD)

Real transactions from `scripts/deploy.sh`:

| Step | Transaction |
|---|---|
| Owner sends 5 XLM to a new address; it waits 2 minutes | [`c07c017b…`](https://stellar.expert/explorer/testnet/tx/c07c017b225eda163ac4fcb4c51a2c0a7f96c9a40976105cb2b6855e359035ce) |
| Guardian cancels a 50 XLM payment; the money returns to the **owner** | [`5996d499…`](https://stellar.expert/explorer/testnet/tx/5996d4991178c932ec028695c9f30cdaa45f620acbf8a118d45e68cd5f5a1df2) |
| After the wait, the 5 XLM is released to the receiver | [`600ab498…`](https://stellar.expert/explorer/testnet/tx/600ab4982215ada011af03f66954f87ee0831c039559b31d9f1159dc988c64a4) |

## How to run

### 1. Install the tools (once)

```bash
# Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
rustup target add wasm32v1-none
# Stellar CLI: download the ready-made binary for your system from
# https://github.com/stellar/stellar-cli/releases
# (cargo install --locked stellar-cli also works, but needs a lot of memory)
```

### 2. Run the tests

```bash
cargo test
```

### 3. Deploy to testnet and run the live demo

```bash
bash scripts/deploy.sh
```

This creates three free testnet accounts (owner, friend, shop), deploys the contract and turns Airlock on. It then shows a waiting payment, a guardian cancel and a release. The demo uses testnet XLM because it's free from Friendbot; any Stellar asset, including USDC, works the same way.

No environment variables are needed for the contract or the demo.

## Contract functions

| Function | Who signs | What it does |
|---|---|---|
| `setup(owner, rules, guardian?)` | owner | Turn Airlock on |
| `send(owner, token, to, amount, min_delay)` | owner | Pay now (trusted contact) or hold for the wait. `min_delay` lets the app ask for a longer wait when its risk check is worried |
| `release(id)` | anyone | Pay the receiver once the wait is over |
| `approve(id)` | guardian | Release a waiting payment now |
| `cancel(caller, id)` | owner or guardian | Send a waiting payment back to the owner |
| `cancel_all(caller, owner)` | owner or guardian | Panic button |
| `add_contact(owner, contact)` | owner | Contact becomes trusted after 24 h |
| `remove_contact(owner, contact)` | owner | Applies at once |
| `propose_change(owner, rules, guardian?)` | owner | Stricter: now. Weaker: after 24 h |
| `apply_change(owner)` | anyone | Apply a waiting change when due |
| `cancel_change(caller, owner)` | owner or guardian | Veto a waiting change |
| `get_account`, `get_transfer`, `get_pending`, `get_change`, `contact_since`, `quote_delay` | — | Read-only |

Rules (amounts in the token's smallest unit; 1 USDC = 10,000,000):

- `contact_limit`: contacts are instant up to this amount
- `small_limit`: up to this amount waits `small_delay`, above waits `large_delay`
- `small_delay` must be more than 0, so a new address always waits
- `large_delay` is at least `small_delay` and at most 30 days

## Honest limits

- **Airlock buys time; it doesn't stop scams on its own.** If neither you nor your guardian notices during the wait, the payment goes through.
- **Receivers wait** for first payments. Contacts and guardian approval are the way around that.
- **It only protects payments sent through Airlock**, not ones sent from a plain wallet.
- **Testnet only, not audited.** Don't use it with real money.
- Undo-style wallets exist on other chains. Airlock's aim is the full package on Stellar: delays, guardian, cooldown on weakening rules, and risk checks.

## License

MIT
