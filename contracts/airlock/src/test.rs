#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::token::{StellarAssetClient, TokenClient};

const USDC: i128 = 10_000_000; // 1 USDC, 7 decimals
const MIN: u64 = 60;
const HOUR: u64 = 60 * MIN;

struct T {
    env: Env,
    air: AirlockClient<'static>,
    usdc: TokenClient<'static>,
    owner: Address,
    friend: Address,
    shop: Address,
}

fn rules() -> Rules {
    Rules {
        contact_limit: 100 * USDC,
        small_limit: 1_000 * USDC,
        small_delay: 10 * MIN,
        large_delay: 24 * HOUR,
        confirm_limit: 200 * USDC,
    }
}

fn setup(with_guardian: bool) -> T {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(1_000_000);

    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let usdc_id = sac.address();
    let owner = Address::generate(&env);
    let friend = Address::generate(&env);
    let shop = Address::generate(&env);
    StellarAssetClient::new(&env, &usdc_id).mint(&owner, &(10_000 * USDC));

    let air_id = env.register(Airlock, ());
    let air = AirlockClient::new(&env, &air_id);
    let guardian = if with_guardian { Some(friend.clone()) } else { None };
    air.setup(&owner, &rules(), &guardian);

    let usdc = TokenClient::new(&env, &usdc_id);
    T { env, air, usdc, owner, friend, shop }
}

fn wait(t: &T, secs: u64) {
    t.env.ledger().with_mut(|l| l.timestamp += secs);
}

#[test]
fn new_address_waits_then_releases() {
    let t = setup(false);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(50 * USDC), &0);
    assert_eq!(t.usdc.balance(&t.shop), 0);
    assert_eq!(t.usdc.balance(&t.air.address), 50 * USDC);

    assert_eq!(t.air.try_release(&id), Err(Ok(Error::TooEarly)));
    wait(&t, 10 * MIN);
    t.air.release(&id);
    assert_eq!(t.usdc.balance(&t.shop), 50 * USDC);
    assert_eq!(t.air.get_transfer(&id).unwrap().status, Status::Released);
    assert_eq!(t.air.get_pending(&t.owner).len(), 0);
    // cannot release twice
    assert_eq!(t.air.try_release(&id), Err(Ok(Error::NotPending)));
}

#[test]
fn owner_cancel_refunds() {
    let t = setup(false);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(500 * USDC), &0);
    t.air.cancel(&t.owner, &id);
    assert_eq!(t.usdc.balance(&t.owner), 10_000 * USDC);
    assert_eq!(t.usdc.balance(&t.shop), 0);
    wait(&t, 2 * HOUR);
    assert_eq!(t.air.try_release(&id), Err(Ok(Error::NotPending)));
}

#[test]
fn guardian_cancel_sends_money_back_to_owner_not_guardian() {
    let t = setup(true);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(500 * USDC), &0);
    t.air.cancel(&t.friend, &id);
    assert_eq!(t.usdc.balance(&t.owner), 10_000 * USDC);
    assert_eq!(t.usdc.balance(&t.friend), 0);
}

#[test]
fn stranger_cannot_cancel() {
    let t = setup(true);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(500 * USDC), &0);
    assert_eq!(t.air.try_cancel(&t.shop, &id), Err(Ok(Error::NotAuthorized)));
    assert_eq!(
        t.air.try_cancel_all(&t.shop, &t.owner),
        Err(Ok(Error::NotAuthorized))
    );
}

#[test]
fn guardian_approval_is_instant() {
    let t = setup(true);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(5_000 * USDC), &0);
    t.air.approve(&id);
    assert_eq!(t.usdc.balance(&t.shop), 5_000 * USDC);
}

#[test]
fn approve_needs_a_guardian() {
    let t = setup(false);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(5 * USDC), &0);
    assert_eq!(t.air.try_approve(&id), Err(Ok(Error::NoGuardian)));
}

#[test]
fn large_payment_waits_longer() {
    let t = setup(false);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(2_000 * USDC), &0);
    let tr = t.air.get_transfer(&id).unwrap();
    assert_eq!(tr.release_at - tr.created_at, 24 * HOUR);
}

#[test]
fn app_can_ask_for_a_longer_wait() {
    let t = setup(false);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(5 * USDC), &(6 * HOUR));
    let tr = t.air.get_transfer(&id).unwrap();
    assert_eq!(tr.release_at - tr.created_at, 6 * HOUR);
}

#[test]
fn new_contact_only_trusted_after_24h() {
    let t = setup(false);
    t.air.add_contact(&t.owner, &t.shop);
    // still waits right after adding
    assert_eq!(t.air.quote_delay(&t.owner, &t.shop, &(50 * USDC)), 10 * MIN);
    wait(&t, CHANGE_DELAY);
    // now instant under the contact limit
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(50 * USDC), &0);
    assert_eq!(t.usdc.balance(&t.shop), 50 * USDC);
    assert_eq!(t.air.get_transfer(&id).unwrap().status, Status::Released);
    // but a big payment to a contact still waits
    assert_eq!(t.air.quote_delay(&t.owner, &t.shop, &(500 * USDC)), 10 * MIN);
    // removing the contact applies at once
    t.air.remove_contact(&t.owner, &t.shop);
    assert_eq!(t.air.quote_delay(&t.owner, &t.shop, &(50 * USDC)), 10 * MIN);
}

#[test]
fn weakening_rules_waits_24h_and_guardian_can_veto() {
    let t = setup(true);
    let mut weaker = rules();
    weaker.small_delay = MIN;
    let at = t.air.propose_change(&t.owner, &weaker, &Some(t.friend.clone()));
    assert_eq!(at, 1_000_000 + CHANGE_DELAY);
    assert_eq!(t.air.get_account(&t.owner).unwrap().rules, rules());
    assert_eq!(t.air.try_apply_change(&t.owner), Err(Ok(Error::TooEarly)));

    // guardian vetoes
    t.air.cancel_change(&t.friend, &t.owner);
    wait(&t, CHANGE_DELAY);
    assert_eq!(t.air.try_apply_change(&t.owner), Err(Ok(Error::NoChange)));

    // proposed again and left alone, it applies after the delay
    t.air.propose_change(&t.owner, &weaker, &Some(t.friend.clone()));
    wait(&t, CHANGE_DELAY);
    t.air.apply_change(&t.owner);
    assert_eq!(t.air.get_account(&t.owner).unwrap().rules, weaker);
}

#[test]
fn stricter_rules_apply_now() {
    let t = setup(false);
    let mut stricter = rules();
    stricter.large_delay = 48 * HOUR;
    stricter.contact_limit = 10 * USDC;
    t.air.propose_change(&t.owner, &stricter, &Some(t.friend.clone())); // adding a guardian is stricter too
    let acc = t.air.get_account(&t.owner).unwrap();
    assert_eq!(acc.rules, stricter);
    assert_eq!(acc.guardian, Some(t.friend.clone()));
}

#[test]
fn removing_guardian_is_delayed() {
    let t = setup(true);
    t.air.propose_change(&t.owner, &rules(), &None);
    assert_eq!(t.air.get_account(&t.owner).unwrap().guardian, Some(t.friend.clone()));
    wait(&t, CHANGE_DELAY);
    t.air.apply_change(&t.owner);
    assert_eq!(t.air.get_account(&t.owner).unwrap().guardian, None);
}

#[test]
fn panic_button_cancels_everything_waiting() {
    let t = setup(true);
    for _ in 0..3 {
        t.air.send(&t.owner, &t.usdc.address, &t.shop, &(100 * USDC), &0);
    }
    assert_eq!(t.air.get_pending(&t.owner).len(), 3);
    assert_eq!(t.air.cancel_all(&t.friend, &t.owner), 3);
    assert_eq!(t.usdc.balance(&t.owner), 10_000 * USDC);
    assert_eq!(t.air.get_pending(&t.owner).len(), 0);
}

#[test]
fn bad_inputs_are_refused() {
    let t = setup(false);
    assert_eq!(
        t.air.try_send(&t.owner, &t.usdc.address, &t.shop, &0, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        t.air.try_send(&t.owner, &t.usdc.address, &t.owner, &(1 * USDC), &0),
        Err(Ok(Error::SelfSend))
    );
    assert_eq!(
        t.air.try_setup(&t.owner, &rules(), &None),
        Err(Ok(Error::AlreadySetUp))
    );
    let mut no_wait = rules();
    no_wait.small_delay = 0;
    let other = Address::generate(&t.env);
    assert_eq!(
        t.air.try_setup(&other, &no_wait, &None),
        Err(Ok(Error::InvalidRules))
    );
    let stranger = Address::generate(&t.env);
    assert_eq!(
        t.air.try_send(&stranger, &t.usdc.address, &t.shop, &(1 * USDC), &0),
        Err(Ok(Error::NotSetUp))
    );
}

#[test]
fn the_right_person_must_sign() {
    let t = setup(true);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(500 * USDC), &0);
    let auths = t.env.auths();
    assert!(auths.iter().any(|(who, _)| *who == t.owner), "send needs the owner");

    t.air.approve(&id);
    let auths = t.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, t.friend, "approve needs the guardian");

    let id2 = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(500 * USDC), &0);
    t.air.cancel(&t.friend, &id2);
    assert_eq!(t.env.auths()[0].0, t.friend, "cancel needs the caller");

    // release needs nobody's signature
    let id3 = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(5 * USDC), &0);
    wait(&t, 10 * MIN);
    t.air.release(&id3);
    assert_eq!(t.env.auths().len(), 0);
}

#[test]
fn receiver_confirms_and_is_paid_at_once() {
    let t = setup(false);
    // exactly at the limit still counts
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(200 * USDC), &0);
    t.air.confirm(&id);
    let auths = t.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, t.shop, "confirm needs the receiver");
    assert_eq!(t.usdc.balance(&t.shop), 200 * USDC);
    assert_eq!(t.air.get_transfer(&id).unwrap().status, Status::Released);
    assert_eq!(t.air.get_pending(&t.owner).len(), 0);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::NotPending)));
}

#[test]
fn nobody_else_can_confirm() {
    let t = setup(true);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(50 * USDC), &0);
    t.env.set_auths(&[]); // the receiver has not signed
    assert!(t.air.try_confirm(&id).is_err());
    assert_eq!(t.usdc.balance(&t.shop), 0);
    assert_eq!(t.air.get_transfer(&id).unwrap().status, Status::Pending);
}

#[test]
fn confirm_is_refused_above_the_limit() {
    let t = setup(false);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(200 * USDC + 1), &0);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::CannotConfirm)));
    assert_eq!(t.usdc.balance(&t.shop), 0);
}

#[test]
fn confirm_cannot_skip_a_wait_the_risk_check_asked_for() {
    let t = setup(false);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(5 * USDC), &(6 * HOUR));
    assert!(t.air.get_transfer(&id).unwrap().held);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::CannotConfirm)));
    // it can still be released after the full wait
    wait(&t, 6 * HOUR);
    t.air.release(&id);
    assert_eq!(t.usdc.balance(&t.shop), 5 * USDC);
}

#[test]
fn cancelled_payment_cannot_be_confirmed() {
    let t = setup(false);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(50 * USDC), &0);
    t.air.cancel(&t.owner, &id);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::NotPending)));
    assert_eq!(t.usdc.balance(&t.owner), 10_000 * USDC);
}

#[test]
fn raising_confirm_limit_waits_24h_but_lowering_is_instant() {
    let t = setup(false);
    let mut weaker = rules();
    weaker.confirm_limit = 500 * USDC;
    assert_eq!(
        t.air.propose_change(&t.owner, &weaker, &None),
        1_000_000 + CHANGE_DELAY
    );
    assert_eq!(t.air.get_account(&t.owner).unwrap().rules, rules());

    // turning confirming off also protects a payment that is already waiting
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(50 * USDC), &0);
    let mut off = rules();
    off.confirm_limit = 0;
    t.air.propose_change(&t.owner, &off, &None);
    assert_eq!(t.air.get_account(&t.owner).unwrap().rules, off);
    assert_eq!(t.air.get_change(&t.owner), None);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::CannotConfirm)));

    let mut negative = rules();
    negative.confirm_limit = -1;
    assert_eq!(
        t.air.try_propose_change(&t.owner, &negative, &None),
        Err(Ok(Error::InvalidRules))
    );
}
