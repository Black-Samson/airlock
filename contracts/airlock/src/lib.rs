//! Airlock: payments you can still take back.
//!
//! An owner's payments go through this contract. Payments to trusted contacts
//! (below a limit) go straight through. Everything else waits in the contract
//! for a delay. During the delay the owner, or their guardian, can cancel and
//! the money returns to the owner. When the delay ends, anyone can release the
//! payment to the recipient.
//!
//! Two things end the wait early. The receiver can confirm a payment up to
//! `confirm_limit`, which shows the address is in use and not a typo. (It does
//! not show the receiver is honest. That is why confirmed payments add up over
//! 24 hours: per receiver to `confirm_limit`, and for all new addresses together
//! to `confirm_total`.) A guardian can co-approve a payment of any size ("two
//! keys = instant").
//!
//! Protection can be turned up instantly, but turning it down (raising limits,
//! shortening delays, changing or removing the guardian, adding a contact)
//! only takes effect after `CHANGE_DELAY`. A scammer on the phone cannot talk
//! a victim into switching Airlock off and paying in the same minute.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env, Map, Vec,
};

/// How long weakening changes wait before they apply (24 hours).
pub const CHANGE_DELAY: u64 = 24 * 60 * 60;
/// Longest delay a payment can be given (30 days).
pub const MAX_DELAY: u64 = 30 * 24 * 60 * 60;
/// Most payments one owner can have waiting at once.
pub const MAX_PENDING: u32 = 50;
/// Most contacts one owner can have.
pub const MAX_CONTACTS: u32 = 50;
/// Confirmed payments add up over this long (24 hours).
pub const CONFIRM_WINDOW: u64 = 24 * 60 * 60;
/// Most payments that can be confirmed per owner in that time.
pub const MAX_CONFIRMS: u32 = 50;

// Storage lifetime: keep entries alive ~30 days, topping up when under ~7 days.
const DAY_LEDGERS: u32 = 17_280; // ~5 s ledgers
const BUMP_TO: u32 = 30 * DAY_LEDGERS;
const BUMP_WHEN_BELOW: u32 = 7 * DAY_LEDGERS;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadySetUp = 1,
    NotSetUp = 2,
    InvalidRules = 3,
    NotFound = 4,
    NotPending = 5,
    TooEarly = 6,
    NotAuthorized = 7,
    NoGuardian = 8,
    NoChange = 9,
    TooManyPending = 10,
    InvalidAmount = 11,
    SelfSend = 12,
    InvalidDelay = 13,
    CannotConfirm = 14,
    ConfirmLimitReached = 15,
    TooManyContacts = 16,
}

/// The owner's protection rules. Amounts are in the token's smallest unit
/// (for USDC on Stellar, 1 USDC = 10_000_000).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Rules {
    /// Contacts are paid instantly up to this amount; above it they wait.
    pub contact_limit: i128,
    /// Payments up to this amount wait `small_delay`; above it, `large_delay`.
    pub small_limit: i128,
    /// Seconds a small payment (or a contact payment above the limit) waits.
    pub small_delay: u64,
    /// Seconds a large payment waits.
    pub large_delay: u64,
    /// A receiver can confirm waiting payments to get them at once, up to this
    /// amount per receiver per 24 hours. 0 turns confirming off.
    pub confirm_limit: i128,
    /// The same, for all receivers together that are not trusted contacts, so
    /// using several addresses does not help a scammer.
    pub confirm_total: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Account {
    pub rules: Rules,
    pub guardian: Option<Address>,
}

/// A weakening change waiting for `CHANGE_DELAY` to pass.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PendingChange {
    pub rules: Rules,
    pub guardian: Option<Address>,
    pub effective_at: u64,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Status {
    Pending = 0,
    Released = 1,
    Cancelled = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Transfer {
    pub owner: Address,
    pub to: Address,
    pub token: Address,
    pub amount: i128,
    pub created_at: u64,
    pub release_at: u64,
    pub status: Status,
    /// The app asked for a minimum wait (its risk check was worried), so the
    /// receiver cannot skip it.
    pub held: bool,
}

/// One confirmed payment, kept while it counts towards the limits.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
struct Confirmed {
    at: u64,
    to: Address,
    amount: i128,
    /// Whether `to` was a trusted contact, which `confirm_total` leaves out.
    contact: bool,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Account(Address),
    Change(Address),
    /// Value: each contact, with the ledger time from which it is trusted.
    Contacts(Address),
    /// Value: the owner's payments that were confirmed lately.
    Confirmed(Address),
    Pending(Address),
    Transfer(u64),
    NextId,
}

// ---------- events ----------

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sent {
    #[topic]
    pub owner: Address,
    #[topic]
    pub to: Address,
    pub id: u64,
    pub amount: i128,
    pub release_at: u64,
    pub instant: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Released {
    #[topic]
    pub owner: Address,
    pub id: u64,
    pub early: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Cancelled {
    #[topic]
    pub owner: Address,
    pub id: u64,
    pub by: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ChangeProposed {
    #[topic]
    pub owner: Address,
    pub effective_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ChangeApplied {
    #[topic]
    pub owner: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ContactAdded {
    #[topic]
    pub owner: Address,
    pub contact: Address,
    pub active_at: u64,
}

// ---------- helpers ----------

fn bump(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, BUMP_WHEN_BELOW, BUMP_TO);
}

fn put<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &DataKey, val: &V) {
    env.storage().persistent().set(key, val);
    bump(env, key);
}

fn load_account(env: &Env, owner: &Address) -> Result<Account, Error> {
    let key = DataKey::Account(owner.clone());
    let acc = env
        .storage()
        .persistent()
        .get::<_, Account>(&key)
        .ok_or(Error::NotSetUp)?;
    bump(env, &key);
    Ok(acc)
}

fn load_transfer(env: &Env, id: u64) -> Result<Transfer, Error> {
    env.storage()
        .persistent()
        .get(&DataKey::Transfer(id))
        .ok_or(Error::NotFound)
}

fn pending_ids(env: &Env, owner: &Address) -> Vec<u64> {
    env.storage()
        .persistent()
        .get(&DataKey::Pending(owner.clone()))
        .unwrap_or(Vec::new(env))
}

fn remove_pending(env: &Env, owner: &Address, id: u64) {
    let ids = pending_ids(env, owner);
    let mut kept = Vec::new(env);
    for x in ids.iter() {
        if x != id {
            kept.push_back(x);
        }
    }
    put(env, &DataKey::Pending(owner.clone()), &kept);
}

fn validate(rules: &Rules) -> Result<(), Error> {
    let ok = rules.contact_limit >= 0
        && rules.small_limit >= 0
        && rules.confirm_limit >= 0
        && rules.confirm_total >= 0
        && rules.small_delay > 0 // new addresses must always wait
        && rules.large_delay >= rules.small_delay
        && rules.large_delay <= MAX_DELAY;
    if ok {
        Ok(())
    } else {
        Err(Error::InvalidRules)
    }
}

/// True when `new` protects at least as much as `old` on every rule.
fn is_stricter(new: &Rules, old: &Rules) -> bool {
    new.contact_limit <= old.contact_limit
        && new.small_limit <= old.small_limit
        && new.small_delay >= old.small_delay
        && new.large_delay >= old.large_delay
        && new.confirm_limit <= old.confirm_limit
        && new.confirm_total <= old.confirm_total
}

fn contacts(env: &Env, owner: &Address) -> Map<Address, u64> {
    env.storage()
        .persistent()
        .get(&DataKey::Contacts(owner.clone()))
        .unwrap_or(Map::new(env))
}

/// The owner's confirmed payments that still count (last `CONFIRM_WINDOW`).
fn recent_confirms(env: &Env, owner: &Address) -> Vec<Confirmed> {
    let all: Vec<Confirmed> = env
        .storage()
        .persistent()
        .get(&DataKey::Confirmed(owner.clone()))
        .unwrap_or(Vec::new(env));
    let now = env.ledger().timestamp();
    let mut recent = Vec::new(env);
    for c in all.iter() {
        if now < c.at + CONFIRM_WINDOW {
            recent.push_back(c);
        }
    }
    recent
}

/// How much `to` can still confirm, given what was confirmed lately.
fn left_to_confirm(rules: &Rules, recent: &Vec<Confirmed>, to: &Address, contact: bool) -> i128 {
    if recent.len() >= MAX_CONFIRMS {
        return 0;
    }
    let mut by_receiver = 0;
    let mut by_new_addresses = 0;
    for c in recent.iter() {
        if c.to == *to {
            by_receiver += c.amount;
        }
        if !c.contact {
            by_new_addresses += c.amount;
        }
    }
    let mut left = rules.confirm_limit - by_receiver;
    if !contact {
        left = left.min(rules.confirm_total - by_new_addresses);
    }
    left.max(0)
}

fn is_active_contact(env: &Env, owner: &Address, who: &Address) -> bool {
    match contacts(env, owner).get(who.clone()) {
        Some(active_at) => env.ledger().timestamp() >= active_at,
        None => false,
    }
}

fn delay_for(rules: &Rules, amount: i128, contact: bool) -> u64 {
    if contact && amount <= rules.contact_limit {
        0
    } else if amount <= rules.small_limit {
        rules.small_delay
    } else {
        rules.large_delay
    }
}

fn caller_allowed(acc: &Account, owner: &Address, caller: &Address) -> bool {
    caller == owner || acc.guardian.as_ref() == Some(caller)
}

/// Pays out one waiting payment: released to the receiver, otherwise back to
/// the owner.
fn finish(env: &Env, id: u64, mut t: Transfer, status: Status) {
    let client = token::TokenClient::new(env, &t.token);
    let payee = if status == Status::Released {
        t.to.clone()
    } else {
        t.owner.clone()
    };
    client.transfer(&env.current_contract_address(), &payee, &t.amount);
    t.status = status;
    put(env, &DataKey::Transfer(id), &t);
    remove_pending(env, &t.owner, id);
}

#[contract]
pub struct Airlock;

#[contractimpl]
impl Airlock {
    /// Turn on Airlock for `owner`. A guardian is optional.
    pub fn setup(
        env: Env,
        owner: Address,
        rules: Rules,
        guardian: Option<Address>,
    ) -> Result<(), Error> {
        owner.require_auth();
        let key = DataKey::Account(owner.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadySetUp);
        }
        validate(&rules)?;
        if guardian.as_ref() == Some(&owner) {
            return Err(Error::InvalidRules);
        }
        put(&env, &key, &Account { rules, guardian });
        Ok(())
    }

    /// Send `amount` of `token` to `to`. The contract decides how long it
    /// waits; the app may ask for a longer wait with `min_delay` (for example
    /// when its risk check finds something odd). With any `min_delay` above 0
    /// the receiver cannot skip the wait. Returns the transfer id.
    pub fn send(
        env: Env,
        owner: Address,
        token: Address,
        to: Address,
        amount: i128,
        min_delay: u64,
    ) -> Result<u64, Error> {
        owner.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if to == owner {
            return Err(Error::SelfSend);
        }
        if min_delay > MAX_DELAY {
            return Err(Error::InvalidDelay);
        }
        let acc = load_account(&env, &owner)?;
        let contact = is_active_contact(&env, &owner, &to);
        let delay = delay_for(&acc.rules, amount, contact).max(min_delay);

        let now = env.ledger().timestamp();
        let id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::NextId)
            .unwrap_or(1u64);
        env.storage().instance().set(&DataKey::NextId, &(id + 1));
        env.storage()
            .instance()
            .extend_ttl(BUMP_WHEN_BELOW, BUMP_TO);

        let client = token::TokenClient::new(&env, &token);
        let instant = delay == 0;
        let status = if instant {
            client.transfer(&owner, &to, &amount);
            Status::Released
        } else {
            let mut ids = pending_ids(&env, &owner);
            if ids.len() >= MAX_PENDING {
                return Err(Error::TooManyPending);
            }
            client.transfer(&owner, &env.current_contract_address(), &amount);
            ids.push_back(id);
            put(&env, &DataKey::Pending(owner.clone()), &ids);
            Status::Pending
        };
        let release_at = now + delay;
        let t = Transfer {
            owner: owner.clone(),
            to: to.clone(),
            token,
            amount,
            created_at: now,
            release_at,
            status,
            held: min_delay > 0,
        };
        put(&env, &DataKey::Transfer(id), &t);
        Sent {
            owner,
            to,
            id,
            amount,
            release_at,
            instant,
        }
        .publish(&env);
        Ok(id)
    }

    /// Anyone can release a waiting payment once its delay is over.
    pub fn release(env: Env, id: u64) -> Result<(), Error> {
        let t = load_transfer(&env, id)?;
        if t.status != Status::Pending {
            return Err(Error::NotPending);
        }
        if env.ledger().timestamp() < t.release_at {
            return Err(Error::TooEarly);
        }
        let owner = t.owner.clone();
        finish(&env, id, t, Status::Released);
        Released {
            owner,
            id,
            early: false,
        }
        .publish(&env);
        Ok(())
    }

    /// The receiver confirms a waiting payment: if it is small enough, it is
    /// released at once. Confirmed payments add up over 24 hours, per receiver
    /// and for all new addresses together, so a big payment cannot sneak
    /// through as many small ones or over several addresses. Uses the owner's current rules, so lowering
    /// `confirm_limit` also protects payments that are already waiting.
    pub fn confirm(env: Env, id: u64) -> Result<(), Error> {
        let t = load_transfer(&env, id)?;
        t.to.require_auth();
        if t.status != Status::Pending {
            return Err(Error::NotPending);
        }
        let acc = load_account(&env, &t.owner)?;
        if t.held || t.amount > acc.rules.confirm_limit {
            return Err(Error::CannotConfirm);
        }
        let contact = is_active_contact(&env, &t.owner, &t.to);
        let mut recent = recent_confirms(&env, &t.owner);
        if t.amount > left_to_confirm(&acc.rules, &recent, &t.to, contact) {
            return Err(Error::ConfirmLimitReached);
        }
        recent.push_back(Confirmed {
            at: env.ledger().timestamp(),
            to: t.to.clone(),
            amount: t.amount,
            contact,
        });
        put(&env, &DataKey::Confirmed(t.owner.clone()), &recent);
        let owner = t.owner.clone();
        finish(&env, id, t, Status::Released);
        Released {
            owner,
            id,
            early: true,
        }
        .publish(&env);
        Ok(())
    }

    /// The guardian co-approves a waiting payment: it is released at once.
    pub fn approve(env: Env, id: u64) -> Result<(), Error> {
        let t = load_transfer(&env, id)?;
        if t.status != Status::Pending {
            return Err(Error::NotPending);
        }
        let acc = load_account(&env, &t.owner)?;
        let guardian = acc.guardian.ok_or(Error::NoGuardian)?;
        guardian.require_auth();
        let owner = t.owner.clone();
        finish(&env, id, t, Status::Released);
        Released {
            owner,
            id,
            early: true,
        }
        .publish(&env);
        Ok(())
    }

    /// The owner or the guardian cancels a waiting payment. The money always
    /// goes back to the owner, never to whoever cancelled.
    pub fn cancel(env: Env, caller: Address, id: u64) -> Result<(), Error> {
        caller.require_auth();
        let t = load_transfer(&env, id)?;
        if t.status != Status::Pending {
            return Err(Error::NotPending);
        }
        let acc = load_account(&env, &t.owner)?;
        if !caller_allowed(&acc, &t.owner, &caller) {
            return Err(Error::NotAuthorized);
        }
        let owner = t.owner.clone();
        finish(&env, id, t, Status::Cancelled);
        Cancelled {
            owner,
            id,
            by: caller,
        }
        .publish(&env);
        Ok(())
    }

    /// Panic button: cancel every waiting payment of `owner`. Returns how many
    /// were cancelled.
    pub fn cancel_all(env: Env, caller: Address, owner: Address) -> Result<u32, Error> {
        caller.require_auth();
        let acc = load_account(&env, &owner)?;
        if !caller_allowed(&acc, &owner, &caller) {
            return Err(Error::NotAuthorized);
        }
        let ids = pending_ids(&env, &owner);
        let count = ids.len();
        // One refund per token, not per payment: with a full waiting list,
        // separate refunds would not fit in one transaction.
        let mut refunds: Map<Address, i128> = Map::new(&env);
        for id in ids.iter() {
            let mut t = load_transfer(&env, id)?;
            let so_far = refunds.get(t.token.clone()).unwrap_or(0);
            refunds.set(t.token.clone(), so_far + t.amount);
            t.status = Status::Cancelled;
            put(&env, &DataKey::Transfer(id), &t);
            Cancelled {
                owner: owner.clone(),
                id,
                by: caller.clone(),
            }
            .publish(&env);
        }
        put(
            &env,
            &DataKey::Pending(owner.clone()),
            &Vec::<u64>::new(&env),
        );
        for (token, amount) in refunds.iter() {
            token::TokenClient::new(&env, &token).transfer(
                &env.current_contract_address(),
                &owner,
                &amount,
            );
        }
        Ok(count)
    }

    /// Add a trusted contact. It only starts counting as trusted after
    /// `CHANGE_DELAY`, because "add my address as a contact" is a scam script.
    pub fn add_contact(env: Env, owner: Address, contact: Address) -> Result<u64, Error> {
        owner.require_auth();
        load_account(&env, &owner)?;
        if contact == owner {
            return Err(Error::SelfSend);
        }
        let mut all = contacts(&env, &owner);
        if let Some(active_at) = all.get(contact.clone()) {
            return Ok(active_at); // already added; keep the original time
        }
        if all.len() >= MAX_CONTACTS {
            return Err(Error::TooManyContacts);
        }
        let active_at = env.ledger().timestamp() + CHANGE_DELAY;
        all.set(contact.clone(), active_at);
        put(&env, &DataKey::Contacts(owner.clone()), &all);
        ContactAdded {
            owner,
            contact,
            active_at,
        }
        .publish(&env);
        Ok(active_at)
    }

    /// Removing a contact makes protection stronger, so it applies at once.
    /// The guardian can do it too, to veto a contact the owner was talked into.
    pub fn remove_contact(
        env: Env,
        caller: Address,
        owner: Address,
        contact: Address,
    ) -> Result<(), Error> {
        caller.require_auth();
        let acc = load_account(&env, &owner)?;
        if !caller_allowed(&acc, &owner, &caller) {
            return Err(Error::NotAuthorized);
        }
        let mut all = contacts(&env, &owner);
        if all.remove(contact).is_none() {
            return Err(Error::NotFound);
        }
        put(&env, &DataKey::Contacts(owner), &all);
        Ok(())
    }

    /// Change rules and/or guardian. Stricter changes apply now. Anything
    /// weaker waits `CHANGE_DELAY`, and the guardian can veto it meanwhile.
    /// Returns the time the change takes effect.
    pub fn propose_change(
        env: Env,
        owner: Address,
        rules: Rules,
        guardian: Option<Address>,
    ) -> Result<u64, Error> {
        owner.require_auth();
        validate(&rules)?;
        if guardian.as_ref() == Some(&owner) {
            return Err(Error::InvalidRules);
        }
        let acc = load_account(&env, &owner)?;
        let guardian_ok = acc.guardian == guardian || acc.guardian.is_none();
        let now = env.ledger().timestamp();
        if guardian_ok && is_stricter(&rules, &acc.rules) {
            put(&env, &DataKey::Account(owner.clone()), &Account { rules, guardian });
            env.storage().persistent().remove(&DataKey::Change(owner.clone()));
            ChangeApplied { owner }.publish(&env);
            return Ok(now);
        }
        let effective_at = now + CHANGE_DELAY;
        put(
            &env,
            &DataKey::Change(owner.clone()),
            &PendingChange {
                rules,
                guardian,
                effective_at,
            },
        );
        ChangeProposed {
            owner,
            effective_at,
        }
        .publish(&env);
        Ok(effective_at)
    }

    /// Anyone can apply a waiting change once its time has come.
    pub fn apply_change(env: Env, owner: Address) -> Result<(), Error> {
        let key = DataKey::Change(owner.clone());
        let ch: PendingChange = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::NoChange)?;
        if env.ledger().timestamp() < ch.effective_at {
            return Err(Error::TooEarly);
        }
        put(
            &env,
            &DataKey::Account(owner.clone()),
            &Account {
                rules: ch.rules,
                guardian: ch.guardian,
            },
        );
        env.storage().persistent().remove(&key);
        ChangeApplied { owner }.publish(&env);
        Ok(())
    }

    /// The owner or the guardian drops a waiting change.
    pub fn cancel_change(env: Env, caller: Address, owner: Address) -> Result<(), Error> {
        caller.require_auth();
        let acc = load_account(&env, &owner)?;
        if !caller_allowed(&acc, &owner, &caller) {
            return Err(Error::NotAuthorized);
        }
        let key = DataKey::Change(owner);
        if !env.storage().persistent().has(&key) {
            return Err(Error::NoChange);
        }
        env.storage().persistent().remove(&key);
        Ok(())
    }

    // ---------- read-only ----------

    pub fn get_account(env: Env, owner: Address) -> Option<Account> {
        env.storage().persistent().get(&DataKey::Account(owner))
    }

    pub fn get_change(env: Env, owner: Address) -> Option<PendingChange> {
        env.storage().persistent().get(&DataKey::Change(owner))
    }

    pub fn get_transfer(env: Env, id: u64) -> Option<Transfer> {
        env.storage().persistent().get(&DataKey::Transfer(id))
    }

    pub fn get_pending(env: Env, owner: Address) -> Vec<u64> {
        pending_ids(&env, &owner)
    }

    /// 0 if not a contact; otherwise the time it became (or becomes) trusted.
    pub fn contact_since(env: Env, owner: Address, contact: Address) -> u64 {
        contacts(&env, &owner).get(contact).unwrap_or(0)
    }

    /// Every contact, with the time it became (or becomes) trusted.
    pub fn get_contacts(env: Env, owner: Address) -> Map<Address, u64> {
        contacts(&env, &owner)
    }

    /// How much `to` can still confirm right now from this owner.
    pub fn confirm_left(env: Env, owner: Address, to: Address) -> Result<i128, Error> {
        let acc = load_account(&env, &owner)?;
        let contact = is_active_contact(&env, &owner, &to);
        let recent = recent_confirms(&env, &owner);
        Ok(left_to_confirm(&acc.rules, &recent, &to, contact))
    }

    /// How long a payment would wait right now, before any app risk check.
    pub fn quote_delay(env: Env, owner: Address, to: Address, amount: i128) -> Result<u64, Error> {
        let acc = load_account(&env, &owner)?;
        let contact = is_active_contact(&env, &owner, &to);
        Ok(delay_for(&acc.rules, amount, contact))
    }
}

#[cfg(test)]
mod test;
