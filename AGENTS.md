# Notes for coding agents (Claude Code etc.)

- Contract: `contracts/airlock/src/lib.rs` (Rust, soroban-sdk 30). Tests: `contracts/airlock/src/test.rs`.
- Run `cargo test` after every contract change; all tests must pass.
- Build the wasm with `stellar contract build`; deploy with `bash scripts/deploy.sh`.
- Never weaken the core promise: money that is cancelled always returns to the **owner**; weakening a rule always waits `CHANGE_DELAY`.
- Keep the README "Status" table honest: mark anything mocked or unfinished.
- Small commits, conventional style (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).
- Never commit secrets (`.env`, Telegram bot token, secret keys).
