# Airlock

**[Try it live → airlock-wheat.vercel.app](https://airlock-wheat.vercel.app)** (Stellar test network, free test money, nothing to install)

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
3. **The receiver can skip the wait.** They open the payment link and confirm. That shows the address is in use and not a typo. It only works up to a limit you set, counted over 24 hours per receiver. A second limit counts all new addresses together, so neither many small payments nor several addresses can sneak past. It never works when the risk check held the payment.
4. **While it waits, you or your guardian can cancel.** The money always goes back to you, never to whoever pressed cancel.
5. **When the wait is over, anyone can release it** to the receiver, so the receiver doesn't have to do anything.
6. **Two keys = instant.** If your guardian approves, the payment goes through right away.
7. **Panic button.** One call cancels everything still waiting.
8. **Protection can't be switched off in a hurry.** Turning protection up is instant. Turning it down (raising limits, shorter waits, changing or removing the guardian, adding a contact) waits 24 hours, and the guardian can veto it. A scammer can't talk you into disabling Airlock and paying in the same call.

## Status

| Part | Status |
|---|---|
| Soroban contract (all rules above) | ✅ Done, 34 unit tests (`cargo test`) |
| Testnet deployment + demo script | ✅ Live on testnet, see [below](#testnet-deployment) |
| Web app on Vercel: [airlock-wheat.vercel.app](https://airlock-wheat.vercel.app) | ✅ Live, deployed from `main` |
| Web app: send (shows which way a payment will go), waiting payments, cancel, release, receiver page with confirm | 🟡 Works on testnet with a practice account; run it locally (below). Connecting the Varial (Freighter) wallet is written but not tested yet |
| Web app: trusted contacts (add, remove, 24-hour countdown) | 🟡 Works on testnet. An instant payment to a contact after the 24 hours is covered by unit tests, not yet tried in the app |
| Risk check: look-alike address, never-used or new account, unusual amount | ✅ Works on testnet, in the web app ([details](#risk-check)) |
| Web app: guardian page (cancel, approve, stop a weaker setting, remove contacts) and panic button | ✅ Works on testnet |
| Web app: changing rules, changing or removing the guardian | ⏳ Planned (the contract already supports them; adding a first guardian works) |
| Web app: apply a weaker setting after its 24 hours, only when the owner presses the button | 🟡 The button, the warning and "keep my protection" work on testnet. Applying after a real 24 hours is not tried yet |
| Watcher: releases payments when their wait is over | ✅ Hosted on Railway: it released payment 81 by itself 15 seconds after its wait ([record](https://stellar.expert/explorer/testnet/tx/575e25ca89a7a055d82e685c02914d7fccbb92c3a85a4f1b01649efa3d8e6f80)). 22 unit tests with the alerts. For now it only releases the demo owner's payments (`ONLY_OWNERS`) |
| Watcher: alerts for guardians on Telegram and in the browser (payments, new contacts, weaker settings, and again 1 hour before a weaker setting can be applied) | 🟡 Written and unit tested. Not yet tried with a real Telegram bot or a real phone |
| Modes: Parent / Business / Trader | ⏳ Planned |

See [PLAN.md](PLAN.md) for the schedule.

## Risk check

Before a payment is sent, the web app looks at public Stellar history and says what it found, in plain words.

| What it sees | What happens |
|---|---|
| **Look-alike address:** the start or end matches a contact, someone you paid, or your own address, but the rest differs | Blocked. It also can't be added as a contact |
| **Address that has never been used** by anyone on Stellar (not just new to you) | Held for 24 hours |
| **Amount far above usual:** over 5 times your middle payment and more than you ever sent (needs 3 earlier payments) | Held for 24 hours |
| **Account less than 7 days old** | A warning only, because honest newcomers look the same |
| **The history service doesn't answer** | Held for 24 hours, to be safe |

The receiver can't skip a hold; you or your guardian can still cancel, and the guardian can approve. Payments you cancelled don't count as "people you know" or "what you usually send". Payments to a trusted contact within your limit skip these checks.

## Testnet deployment

Contract: [`CDFPNSFD4V7P5EHVGRIYI4Q63UYM4SVZ3XKQSIKQZKDNPCL5FEBZSDOS`](https://stellar.expert/explorer/testnet/contract/CDFPNSFD4V7P5EHVGRIYI4Q63UYM4SVZ3XKQSIKQZKDNPCL5FEBZSDOS)

Real transactions (all from `scripts/deploy.sh`, except the panic button test):

| Step | Transaction |
|---|---|
| Owner sends 5 XLM to a new address; it waits 2 minutes | [`e537d93b…`](https://stellar.expert/explorer/testnet/tx/e537d93bf4c56413b2b8320a3f6fbfcb508caa62475ece1ea652776079a26274) |
| Guardian cancels a 50 XLM payment; the money returns to the **owner** | [`e78bd328…`](https://stellar.expert/explorer/testnet/tx/e78bd32842731d024eaaebbb0e1437fdd90faaa9ea2b20e532130f62e8f4c695) |
| Receiver confirms a 7 XLM payment; it is released at once | [`6b351601…`](https://stellar.expert/explorer/testnet/tx/6b351601c4cbcb1f9d64143da2fa1365aded7c02661c157c9658f3b56fb8cf08) |
| Panic button: 50 waiting payments cancelled in one transaction | [`b1d2da7b…`](https://stellar.expert/explorer/testnet/tx/b1d2da7b2600762746a30c1e931e6e3f8e3dbcb3a6ad5cff23847ea35059a9b8) |
| After the wait, the 5 XLM is released to the receiver | [`6ad1c3c3…`](https://stellar.expert/explorer/testnet/tx/6ad1c3c34968552fe5f1d886ed6cbf12fd9777b8c436b3228dc60585509c603d) |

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

To try the guardian, open `#/guardian` in a private window: it gets its own practice account.

Choose "Try it with a practice account" to test without a wallet: it makes a throwaway testnet account with free XLM in your browser. `npm test` runs the web tests.

### 5. Run the watcher (optional)

It releases every payment whose wait is over, and alerts guardians on Telegram and in their browser.

```bash
cd watcher
npm install
cp .env.example .env   # the public testnet contract ID
npm start              # npm test runs its tests
```

The watcher makes its own testnet account to pay fees. It has no special rights: it can only do what anyone can, which is release a payment after its wait.

For alerts in the browser, put `VITE_WATCHER_URL=http://localhost:8787` in `web/.env` and restart the web app. The guardian page then shows "Turn on alerts". They arrive even when the site is closed. On an iPhone or iPad, Airlock must first be added to the Home Screen.

For alerts on Telegram, make a bot with [@BotFather](https://t.me/BotFather) and put its token in `watcher/.env` (secret, never commit it). Put the bot's name in `web/.env` as `VITE_TELEGRAM_BOT`, and the guardian page shows "Get alerts on Telegram". Alerts only contain links: cancelling and approving still needs the guardian's own wallet. Run one watcher per bot.

### 6. Host the watcher (optional)

The `Dockerfile` in the repo root builds the watcher. Most hosts build it by themselves, Railway included. Settings:

| Variable | Value |
|---|---|
| `CONTRACT_ID` | the contract above |
| `PORT` | `8787`, and point the public domain at it |
| `APP_URL` | where the web app runs; only that site can turn on browser alerts |
| `TELEGRAM_BOT_TOKEN` | optional, secret |
| `ONLY_OWNERS` | optional |

Mount a volume at `/data`. Without one, the keeper account and every alert sign-up are lost on each deploy.

## Contract functions

| Function | Who signs | What it does |
|---|---|---|
| `setup(owner, rules, guardian?)` | owner | Turn Airlock on |
| `send(owner, token, to, amount, min_delay)` | owner | Pay now (trusted contact) or hold for the wait. `min_delay` lets the app's risk check ask for a longer wait, which the receiver cannot skip |
| `release(id)` | anyone | Pay the receiver once the wait is over |
| `confirm(id)` | receiver | Get a waiting payment now, if the last 24 hours stay within `confirm_limit` and `confirm_total`, and the risk check did not hold it |
| `approve(id)` | guardian | Release a waiting payment now |
| `cancel(caller, id)` | owner or guardian | Send a waiting payment back to the owner |
| `cancel_all(caller, owner)` | owner or guardian | Panic button |
| `add_contact(owner, contact)` | owner | Contact becomes trusted after 24 h |
| `remove_contact(caller, owner, contact)` | owner or guardian | Applies at once; also how a guardian vetoes a new contact |
| `propose_change(owner, rules, guardian?)` | owner | Stricter: now. Weaker: after 24 h |
| `apply_change(owner)` | anyone | Apply a waiting change when due |
| `cancel_change(caller, owner)` | owner or guardian | Veto a waiting change |
| `get_account`, `get_transfer`, `get_pending`, `get_change`, `get_contacts`, `contact_since`, `confirm_left`, `quote_delay` | — | Read-only |

Rules (amounts in the token's smallest unit; 1 USDC = 10,000,000):

- `contact_limit`: contacts are instant up to this amount
- `small_limit`: up to this amount waits `small_delay`, above waits `large_delay`
- `confirm_limit`: one receiver can confirm payments up to this total in any 24 hours to skip the wait; 0 turns this off
- `confirm_total`: the same, for all receivers together that are not trusted contacts
- `small_delay` must be more than 0, so a new address always waits
- `large_delay` is at least `small_delay` and at most 30 days

## Honest limits

- **Airlock buys time; it doesn't stop scams on its own.** If neither you nor your guardian notices during the wait, the payment goes through.
- **A scammer can confirm too.** Confirming catches wrong addresses, not dishonest receivers. The damage is capped: in any 24 hours, `confirm_limit` per receiver and `confirm_total` for all new addresses together.
- **The risk check runs in the web app,** so someone calling the contract directly skips it. The waits, limits and 24-hour rules are enforced by the contract.
- **The look-alike check only knows your contacts and your last 200 operations.** A first payment has nothing to compare with.
- **Anyone can get alerts about any address.** They only tell what is already public on the blockchain.
- **After its 24 hours, the contract lets anyone apply a weaker setting,** not only the owner. The web app only offers it to the owner, with a warning, and the watcher never does it. Making the contract insist on the owner's signature is planned.
- **Receivers wait** for first payments. Contacts, confirming and guardian approval are the way around that.
- **It only protects payments sent through Airlock**, not ones sent from a plain wallet.
- **Testnet only, not audited.** Don't use it with real money.
- Undo-style wallets exist on other chains. Airlock's aim is the full package on Stellar: delays, guardian, cooldown on weakening rules, and risk checks.

## License

MIT
