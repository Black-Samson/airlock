# Airlock

**Instant for normal payments. A safety pause only when something looks wrong.**

Airlock makes crypto payments you can still take back.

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
3. **The receiver can skip the wait.** They open the payment link and confirm. That shows the address is in use and not a typo. It only works up to a limit you set, and never when the app's risk check asked for a longer wait.
4. **While it waits, you or your guardian can cancel.** The money always goes back to you, never to whoever pressed cancel.
5. **When the wait is over, anyone can release it** to the receiver, so the receiver doesn't have to do anything.
6. **Two keys = instant.** If your guardian approves, the payment goes through right away.
7. **Panic button.** One call cancels everything still waiting.
8. **Protection can't be switched off in a hurry.** Turning protection up is instant. Turning it down (raising limits, shorter waits, changing or removing the guardian, adding a contact) waits 24 hours, and the guardian can veto it. A scammer can't talk you into disabling Airlock and paying in the same call.

## Status

| Part | Status |
|---|---|
| Soroban contract (all rules above) | ✅ Done, 21 unit tests (`cargo test`) |
| Testnet deployment + demo script | ✅ Live on testnet, see [below](#testnet-deployment) |
| Web app: send (shows which way a payment will go), waiting payments, cancel, release, receiver page with confirm | 🟡 Works on testnet with a practice account; run it locally (below). Connecting the Varial (Freighter) wallet is written but not tested yet |
| Web app: trusted contacts, guardian page, panic button, changing rules | ⏳ Planned (the contract already supports them) |
| Risk check (new account, look-alike address, unusual amount, split payments) | ⏳ Planned |
| Telegram guardian alerts + auto-release keeper | ⏳ Planned |
| Modes: Parent / Business / Trader | ⏳ Planned |

See [PLAN.md](PLAN.md) for the schedule.

## Testnet deployment

Contract: [`CDITBDIK3NJMM7Z7RWV6IUUN5XS7BEJZH4GORN3UPIBPI3USMO7UY53Y`](https://stellar.expert/explorer/testnet/contract/CDITBDIK3NJMM7Z7RWV6IUUN5XS7BEJZH4GORN3UPIBPI3USMO7UY53Y)

Real transactions from `scripts/deploy.sh`:

| Step | Transaction |
|---|---|
| Owner sends 5 XLM to a new address; it waits 2 minutes | [`a8b1a1c3…`](https://stellar.expert/explorer/testnet/tx/a8b1a1c3ec2fe0a31be62570a7fd86f5eb4be27db85bde69b77bb55580fe2c2f) |
| Guardian cancels a 50 XLM payment; the money returns to the **owner** | [`72e55639…`](https://stellar.expert/explorer/testnet/tx/72e55639ef71bc2f667a924bf4e1aadfe07f1809a4f923edca74c0b6e6c79111) |
| Receiver confirms a 7 XLM payment; it is released at once | [`8961f9f1…`](https://stellar.expert/explorer/testnet/tx/8961f9f16294faf37afcff427a293c73a7b306612c094f0c1928050836d11569) |
| After the wait, the 5 XLM is released to the receiver | [`2223d1ab…`](https://stellar.expert/explorer/testnet/tx/2223d1ab92cd3db2262b19faccf1bbaebc053861f1f90c0a998cf779a3f2f6d6) |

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

### 4. Run the web app

Needs Node 22 or newer.

```bash
cd web
npm install
cp .env.example .env   # the public testnet contract ID, no secrets
npm run dev            # then open http://localhost:5173
```

Choose "Try it with a practice account" to test without a wallet: it makes a throwaway testnet account with free XLM in your browser. `npm test` runs the web tests.

## Contract functions

| Function | Who signs | What it does |
|---|---|---|
| `setup(owner, rules, guardian?)` | owner | Turn Airlock on |
| `send(owner, token, to, amount, min_delay)` | owner | Pay now (trusted contact) or hold for the wait. `min_delay` lets the app ask for a longer wait when its risk check is worried |
| `release(id)` | anyone | Pay the receiver once the wait is over |
| `confirm(id)` | receiver | Get a waiting payment now, if it is at or under `confirm_limit` and was not held by the risk check |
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
- `confirm_limit`: the receiver can confirm payments up to this amount to skip the wait; 0 turns this off
- `small_delay` must be more than 0, so a new address always waits
- `large_delay` is at least `small_delay` and at most 30 days

## Honest limits

- **Airlock buys time; it doesn't stop scams on its own.** If neither you nor your guardian notices during the wait, the payment goes through.
- **A scammer can confirm too.** Confirming catches wrong addresses, not dishonest receivers. `confirm_limit` caps each payment, but nothing caps the total of many small ones yet.
- **"Looks wrong" is simple today:** a new address or a big amount. The smarter risk check is still planned.
- **Receivers wait** for first payments. Contacts, confirming and guardian approval are the way around that.
- **It only protects payments sent through Airlock**, not ones sent from a plain wallet.
- **Testnet only, not audited.** Don't use it with real money.
- Undo-style wallets exist on other chains. Airlock's aim is the full package on Stellar: delays, guardian, cooldown on weakening rules, and risk checks.

## License

MIT
