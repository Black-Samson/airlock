# Progress

Last updated: 20 Dec 2026. Deadline: **29 Dec 2026, 20:00 UTC**. Schedule: [PLAN.md](PLAN.md).

> **Do not redeploy the contract until the demo video is filmed.** A new contract starts empty: accounts, waiting payments and contacts are gone, and the demo contact's 24 hours start again.

## Live on testnet

| What | Value |
|---|---|
| Contract ID | [`CDFPNSFD4V7P5EHVGRIYI4Q63UYM4SVZ3XKQSIKQZKDNPCL5FEBZSDOS`](https://stellar.expert/explorer/testnet/contract/CDFPNSFD4V7P5EHVGRIYI4Q63UYM4SVZ3XKQSIKQZKDNPCL5FEBZSDOS) |
| Demo owner (`airlock-owner` in the Stellar CLI) | `GCB3YYP6QZBAEF44XL7WJLXCMPEFVUHH5GMYN75K775ES45DGQQBMVM2` |
| Demo guardian (`airlock-friend`) | `GAAJP2GRS4KVAR6WSKGK4BMD2ZQBWTCF7ZKAKMORVT4R7N3D34LQX2UB` |
| Demo contact (`airlock-contact`) | `GBQGKBG42PRS7X6M6CTW35G6ODVP6VMLUGUHZFPN3XPXPVZ4K3BRAJMR` |
| Demo contact becomes trusted | **21 Dec 2026, 18:46 UTC**, for the demo owner only |

A practice account in a browser is a different owner. To film with one, add the contact there too, at least 24 hours before.

## Done

- **Contract:** waits, cancel, release, guardian approval, receiver confirm with daily caps (per receiver and for all new addresses), contacts, 24-hour delay on weaker settings, guardian veto, panic button. 34 unit tests.
- **Panic button with a full list:** 50 waiting payments cancelled in one testnet transaction.
- **Web app:** home page with the live chamber, send, waiting payments, receiver page, contacts, guardian page, panic button, adding a first guardian. 27 unit tests for amounts, links, payment paths, risk check and history.
- **Risk check:** look-alike address (blocked); never-used address and unusual amount (held 24 hours); new account (warning).
- **Watcher** (`watcher/`): releases payments when their wait is over (tried on testnet with payment 76), and sends the same alerts to Telegram and browsers: waiting payments, new contacts, weaker settings, and again 1 hour before one can be applied. 22 unit tests.
- **Weaker settings** are never applied automatically. After 24 hours the owner gets an "Apply this change" button with a warning.
- **Home page:** how it works, questions, footer.
- **Brand:** logo, app icons, colours, font.

The main flows were also run end to end in separate automated browsers against testnet, with practice accounts. Those scripts are not in this repo.

## Left to do

1. **Finish the watcher:** make the Telegram bot with @BotFather, put the token in `watcher/.env` and the name in `web/.env`, try Telegram and browser alerts on a real phone, and choose where it runs all day.
2. **Modes:** Parent, Business, Trader.
3. **Deploy the web app** to Vercel and put the link in the README.
4. **Demo video.**
5. **DoraHacks submission.**

**After the video** (the user's plan): make `apply_change` owner-only (one line and a test), then redeploy. A new contract starts empty, so update `VITE_CONTRACT_ID`, the watcher's `CONTRACT_ID`, the README and this file.

If there is time: a screen for changing rules and for changing or removing the guardian (the contract already supports both).

## Known issues

- **Payments release by themselves only while the watcher runs,** and it is not hosted yet. Without it, someone has to press "Release it now" or "Collect it now".
- **The watcher releases every overdue payment on the contract,** including old practice ones. While filming, set `ONLY_OWNERS` in `watcher/.env` to limit it.
- **Alerts are untested on real devices:** no real Telegram bot and no real phone or browser notification yet. Google's push server did answer the watcher.
- **`apply_change` in the contract accepts anyone's call after the 24 hours.** The app offers it only to the owner. To enforce that, add `owner.require_auth()` to `apply_change` at the first redeploy after the video.
- **No screen makes a weaker change yet,** so the "Apply this change" button only shows for changes made with the Stellar CLI.
- **The Varial (formerly Freighter) wallet connection is untested.** Only practice accounts have been tried.
- **An instant payment to a trusted contact has not been tried in the app,** only in unit tests. Check it once the demo contact is trusted.
- **The risk check runs only in the web app.** Calling the contract directly skips it, but not the waits and limits.
- **Contact names stay in one browser.** On another device, contacts show without names.
- **Practice account keys are stored unencrypted in the browser.** Fine for free test money only.
- **npm reports a moderate issue** in `semver`, used by Varial's own package. No fix was available when last checked.
- **Testnet only, not audited.**
