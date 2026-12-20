#!/usr/bin/env bash
# Deploys Airlock to Stellar testnet and runs a short live demo.
# Run from the repo root in WSL/Linux/macOS:  bash scripts/deploy.sh
# Needs: Rust, the wasm32v1-none target and the Stellar CLI (see README).
#
# To run the demo again on a contract you already deployed:
#   CONTRACT_ID=C... bash scripts/deploy.sh
#
# The demo uses testnet XLM as the token because Friendbot funds it for free.
# Airlock works with any Stellar asset (USDC included); only the token id changes.
set -euo pipefail

NET=testnet
OWNER=airlock-owner
FRIEND=airlock-friend
SHOP=airlock-shop

step() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }

step "Creating and funding three test accounts (owner, friend, shop)"
for k in $OWNER $FRIEND $SHOP; do
  if ! stellar keys address "$k" >/dev/null 2>&1; then
    stellar keys generate "$k" --network $NET --fund
  fi
done
OWNER_ADDR=$(stellar keys address $OWNER)
FRIEND_ADDR=$(stellar keys address $FRIEND)
SHOP_ADDR=$(stellar keys address $SHOP)
echo "owner:  $OWNER_ADDR"
echo "friend: $FRIEND_ADDR"
echo "shop:   $SHOP_ADDR"

if [ -n "${CONTRACT_ID:-}" ]; then
  step "Using the contract that is already deployed"
else
  step "Building the contract"
  stellar contract build
  WASM=target/wasm32v1-none/release/airlock.wasm

  step "Deploying"
  CONTRACT_ID=$(stellar contract deploy --wasm "$WASM" --source $OWNER --network $NET)
fi
echo "$CONTRACT_ID" > .contract-id
echo "contract: $CONTRACT_ID"

XLM=$(stellar contract id asset --asset native --network $NET)
echo "token (testnet XLM): $XLM"

call() { stellar contract invoke --id "$CONTRACT_ID" --network $NET "$@"; }

# Demo rules, in stroops (1 XLM = 10,000,000):
#   contacts instant up to 10 XLM, small payments up to 100 XLM wait 2 minutes,
#   bigger payments wait 24 hours. A receiver can confirm up to 100 XLM,
#   all new addresses together up to 200 XLM. Real users would pick longer waits.
RULES='{"contact_limit":"100000000","small_limit":"1000000000","small_delay":120,"large_delay":86400,"confirm_limit":"1000000000","confirm_total":"2000000000"}'

step "Turning on Airlock for the owner, with the friend as guardian"
if [ "$(call --source $OWNER -- get_account --owner "$OWNER_ADDR")" = "null" ]; then
  # The guardian is optional in the contract, so the CLI wants it as JSON (in quotes).
  call --source $OWNER -- setup --owner "$OWNER_ADDR" --rules "$RULES" --guardian "\"$FRIEND_ADDR\""
else
  echo "Already turned on for this owner"
fi

step "Sending 5 XLM to a new address (it waits 2 minutes)"
ID1=$(call --source $OWNER -- send --owner "$OWNER_ADDR" --token "$XLM" --to "$SHOP_ADDR" --amount 50000000 --min_delay 0 | tr -d '"')
echo "transfer id: $ID1"
call --source $OWNER -- get_transfer --id "$ID1"

step "Sending 50 XLM, then the guardian cancels it (money goes back to the owner)"
ID2=$(call --source $OWNER -- send --owner "$OWNER_ADDR" --token "$XLM" --to "$SHOP_ADDR" --amount 500000000 --min_delay 0 | tr -d '"')
call --source $FRIEND -- cancel --caller "$FRIEND_ADDR" --id "$ID2"
call --source $OWNER -- get_transfer --id "$ID2"

step "Sending 7 XLM, then the receiver confirms it (no waiting)"
ID3=$(call --source $OWNER -- send --owner "$OWNER_ADDR" --token "$XLM" --to "$SHOP_ADDR" --amount 70000000 --min_delay 0 | tr -d '"')
call --source $SHOP -- confirm --id "$ID3"
call --source $OWNER -- get_transfer --id "$ID3"

step "Waiting 2 minutes, then anyone releases the first payment"
sleep 125
for try in 1 2 3; do # the test network is sometimes slow to answer
  call --source $SHOP -- release --id "$ID1" && break
  [ "$try" = 3 ] && exit 1
  sleep 5
done
call --source $OWNER -- get_transfer --id "$ID1"

step "Done. Contract id saved in .contract-id"
echo "Look it up: https://stellar.expert/explorer/testnet/contract/$CONTRACT_ID"
