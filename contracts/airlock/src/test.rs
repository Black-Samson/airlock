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
        confirm_total: 500 * USDC,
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
    t.air.remove_contact(&t.owner, &t.owner, &t.shop);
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

fn send(t: &T, to: &Address, usdc: i128) -> u64 {
    t.air.send(&t.owner, &t.usdc.address, to, &(usdc * USDC), &0)
}

#[test]
fn many_small_confirms_cannot_pass_the_limit() {
    let t = setup(false); // confirm_limit is 200
    for _ in 0..3 {
        t.air.confirm(&send(&t, &t.shop, 60));
    }
    assert_eq!(t.air.confirm_left(&t.owner, &t.shop), 20 * USDC);
    let id = send(&t, &t.shop, 60);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::ConfirmLimitReached)));
    assert_eq!(t.usdc.balance(&t.shop), 180 * USDC);

    // what is left can still be used, down to exactly zero
    t.air.confirm(&send(&t, &t.shop, 20));
    assert_eq!(t.air.confirm_left(&t.owner, &t.shop), 0);

    // the refused payment is safe: it can be released after its wait
    wait(&t, 10 * MIN);
    t.air.release(&id);
    assert_eq!(t.usdc.balance(&t.shop), 260 * USDC);
}

#[test]
fn confirm_limit_frees_up_24h_after_each_payment() {
    let t = setup(false);
    t.air.confirm(&send(&t, &t.shop, 150));
    wait(&t, 23 * HOUR);
    t.air.confirm(&send(&t, &t.shop, 50));

    // one second before the first payment is 24 h old, nothing is left
    wait(&t, HOUR - 1);
    let id = send(&t, &t.shop, 150);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::ConfirmLimitReached)));
    // then only the first payment stops counting, not the second
    wait(&t, 1);
    assert_eq!(t.air.confirm_left(&t.owner, &t.shop), 150 * USDC);
    t.air.confirm(&id);
    assert_eq!(t.air.confirm_left(&t.owner, &t.shop), 0);
}

#[test]
fn each_receiver_has_their_own_confirm_total() {
    let t = setup(false);
    t.air.confirm(&send(&t, &t.shop, 200));
    assert_eq!(t.air.confirm_left(&t.owner, &t.friend), 200 * USDC);
    t.air.confirm(&send(&t, &t.friend, 200));
    assert_eq!(t.usdc.balance(&t.friend), 200 * USDC);
}

#[test]
fn lowering_the_limit_counts_what_was_already_confirmed() {
    let t = setup(false);
    t.air.confirm(&send(&t, &t.shop, 100));
    let mut lower = rules();
    lower.confirm_limit = 80 * USDC;
    t.air.propose_change(&t.owner, &lower, &None);
    assert_eq!(t.air.confirm_left(&t.owner, &t.shop), 0);
    let id = send(&t, &t.shop, 1);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::ConfirmLimitReached)));
}

#[test]
fn a_risk_hold_counts_even_when_it_is_not_longer_than_the_rules() {
    let t = setup(false);
    let id = t.air.send(&t.owner, &t.usdc.address, &t.shop, &(5 * USDC), &(10 * MIN));
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::CannotConfirm)));
}

#[test]
fn contacts_are_listed_with_their_start_time() {
    let t = setup(false);
    assert_eq!(t.air.get_contacts(&t.owner).len(), 0);
    t.air.add_contact(&t.owner, &t.shop);
    wait(&t, HOUR);
    t.air.add_contact(&t.owner, &t.friend);
    // adding again does not restart or shorten the wait
    assert_eq!(t.air.add_contact(&t.owner, &t.shop), 1_000_000 + CHANGE_DELAY);

    let all = t.air.get_contacts(&t.owner);
    assert_eq!(all.len(), 2);
    assert_eq!(all.get(t.shop.clone()), Some(1_000_000 + CHANGE_DELAY));
    assert_eq!(all.get(t.friend.clone()), Some(1_000_000 + HOUR + CHANGE_DELAY));

    t.air.remove_contact(&t.owner, &t.owner, &t.shop);
    assert_eq!(t.air.get_contacts(&t.owner).len(), 1);
    assert_eq!(
        t.air.try_remove_contact(&t.owner, &t.owner, &t.shop),
        Err(Ok(Error::NotFound))
    );
}

#[test]
fn guardian_can_veto_a_new_contact_but_strangers_cannot() {
    let t = setup(true);
    t.air.add_contact(&t.owner, &t.shop);
    assert_eq!(
        t.air.try_remove_contact(&t.shop, &t.owner, &t.shop),
        Err(Ok(Error::NotAuthorized))
    );
    t.air.remove_contact(&t.friend, &t.owner, &t.shop);
    assert_eq!(t.env.auths()[0].0, t.friend, "the guardian signs the veto");
    wait(&t, CHANGE_DELAY);
    assert_eq!(t.air.quote_delay(&t.owner, &t.shop, &(5 * USDC)), 10 * MIN);
}

#[test]
fn contact_list_has_a_maximum() {
    let t = setup(false);
    for _ in 0..MAX_CONTACTS {
        t.air.add_contact(&t.owner, &Address::generate(&t.env));
    }
    assert_eq!(
        t.air.try_add_contact(&t.owner, &t.shop),
        Err(Ok(Error::TooManyContacts))
    );
}

#[test]
fn several_addresses_share_one_daily_total() {
    let t = setup(false); // 200 per receiver, 500 for all new addresses
    let [a, b, c, d] = core::array::from_fn(|_| Address::generate(&t.env));
    t.air.confirm(&send(&t, &a, 200));
    wait(&t, HOUR);
    t.air.confirm(&send(&t, &b, 200));
    assert_eq!(t.air.confirm_left(&t.owner, &c), 100 * USDC);
    let id = send(&t, &c, 101);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::ConfirmLimitReached)));
    t.air.confirm(&send(&t, &c, 100));

    // the total is used up, even for an address that never confirmed anything
    assert_eq!(t.air.confirm_left(&t.owner, &d), 0);
    let id = send(&t, &d, 1);
    assert_eq!(t.air.try_confirm(&id), Err(Ok(Error::ConfirmLimitReached)));

    // it frees up 24 h after the first payment, by that payment only
    wait(&t, 23 * HOUR);
    assert_eq!(t.air.confirm_left(&t.owner, &d), 200 * USDC);
    t.air.confirm(&id);
    assert_eq!(t.usdc.balance(&d), 1 * USDC);
}

#[test]
fn trusted_contacts_do_not_use_up_the_total() {
    let t = setup(false);
    t.air.add_contact(&t.owner, &t.friend);
    wait(&t, CHANGE_DELAY);
    // above the contact limit (100), so it waits and can be confirmed
    t.air.confirm(&send(&t, &t.friend, 150));
    let [a, b, c] = core::array::from_fn(|_| Address::generate(&t.env));
    t.air.confirm(&send(&t, &a, 200));
    t.air.confirm(&send(&t, &b, 200));
    t.air.confirm(&send(&t, &c, 100));
    // new addresses are done for today; the contact still has their own limit
    assert_eq!(t.air.confirm_left(&t.owner, &t.shop), 0);
    assert_eq!(t.air.confirm_left(&t.owner, &t.friend), 50 * USDC);
}

#[test]
fn raising_the_total_waits_24h_but_lowering_is_instant() {
    let t = setup(false);
    let mut weaker = rules();
    weaker.confirm_total += 1;
    assert_eq!(
        t.air.propose_change(&t.owner, &weaker, &None),
        1_000_000 + CHANGE_DELAY
    );
    let mut stricter = rules();
    stricter.confirm_total = 50 * USDC;
    t.air.propose_change(&t.owner, &stricter, &None);
    assert_eq!(t.air.confirm_left(&t.owner, &t.shop), 50 * USDC);
}

#[test]
fn panic_button_works_with_a_full_waiting_list() {
    let t = setup(true);
    for _ in 0..MAX_PENDING {
        send(&t, &t.shop, 10);
    }
    assert_eq!(
        t.air.try_send(&t.owner, &t.usdc.address, &t.shop, &USDC, &0),
        Err(Ok(Error::TooManyPending))
    );
    assert_eq!(t.air.cancel_all(&t.owner, &t.owner), MAX_PENDING);
    assert_eq!(t.usdc.balance(&t.owner), 10_000 * USDC);
    assert_eq!(t.air.get_pending(&t.owner).len(), 0);
    send(&t, &t.shop, 10); // and the owner can send again
}

#[test]
fn panic_button_refunds_every_token() {
    let t = setup(false);
    let other = t
        .env
        .register_stellar_asset_contract_v2(Address::generate(&t.env))
        .address();
    StellarAssetClient::new(&t.env, &other).mint(&t.owner, &500);
    send(&t, &t.shop, 10);
    t.air.send(&t.owner, &other, &t.shop, &300, &0);
    t.air.send(&t.owner, &other, &t.shop, &200, &0);
    let done = send(&t, &t.shop, 20);
    t.air.confirm(&done); // already paid, so it must not be refunded

    assert_eq!(t.air.cancel_all(&t.owner, &t.owner), 3);
    assert_eq!(TokenClient::new(&t.env, &other).balance(&t.owner), 500);
    assert_eq!(t.usdc.balance(&t.owner), 9_980 * USDC);
    assert_eq!(t.usdc.balance(&t.air.address), 0);
    assert_eq!(t.air.get_transfer(&done).unwrap().status, Status::Released);
}
