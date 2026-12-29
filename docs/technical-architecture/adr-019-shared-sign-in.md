# ADR-019: Sign-in from a shared package, with email codes

**Status:** Accepted
**Date:** 2026-12-24

## Context

The deck app had its own password forms, and the story app had no accounts. The docs described a third way (NextAuth). Another product of the same owner already had a tested sign-in with email codes. There is no hosted site yet, but sign-in must be ready for one.

## Decision

1. Both apps install `@emk/auth` and `@emk/ui-kit` as versioned releases of the public repository `EMK-solutions/shared-packages`. This repository keeps no copy of their code.
2. People log in with an email code. There are no passwords. Google and GitHub are options. Anybody may create an account.
3. Visual Story has its own Supabase project. Accounts are not shared with other products.
4. In the story app, watching is open and making needs an account. A list names what is open, and everything else is locked. The lock is always on in a production build, and off on the dev server unless a setting turns it on.

### Addition of 2026-12-26: a bot check

Cloudflare Turnstile checks before each code by email. Everybody may sign up, so without a check a script could use up the emails of a day. The check is part of `@emk/auth`, and a site switches it on with its site key. The Supabase project holds the lock: it refuses a request for a code without a token. In development there is no check.

### Addition of 2026-12-29: the database stores no passwords

The apps have no password forms, but the auth server of Supabase can also take passwords. So the database holds the rule: **no account can have a password** (`supabase/migrations/20261229120000_no_passwords.sql`).

- A new account is stored without a password, whatever came with it. This is not an error, because the auth server makes up a random password for each new address that logs in with a code.
- An account in use refuses a password with the error "This site has no passwords.". The auth server answers such a request with 500.
- Passwords that were stored before are deleted. Nobody is logged out.

Why: a log-in needs the mailbox of the person. A password would be a second way in that the person may not know about, and it would stay after a connected app or a device is removed.

The rule is two triggers on `auth.users`, a table that belongs to Supabase. They name no column, so the auth server can still change its table. `pnpm test:db` checks the rule, but it runs without the auth server and with the first tables of it. So try log-ins on a local Supabase too:

- After an update of the Supabase CLI: by code, with a new address and again with the same one.
- Before Google, GitHub, invitations or phone numbers are switched on: in that new way itself, as a new person and again as a known one. A log-in by code says nothing about them.

**When log-ins fail on the hosted site.** Supabase updates the hosted auth server on its own, and a new version could use the column in another way. The log of the auth server then shows an error of the database. This statement in the SQL editor takes the rule off, the function and both triggers:

```sql
drop function public.keep_passwords_out() cascade;
```

If log-ins work again, the rule was the reason. Without it passwords can be stored, so bring it back soon with a new migration that fits the new version and also deletes the passwords stored in between. If log-ins still fail, the reason is another one: run the statements of the migration again.

## Alternatives

- **Keep the password forms.** They needed resets, strength rules and leak checks, and their return addresses were not checked safely.
- **Copy the forms into this repository.** Copies drift apart and miss security fixes.
- **One Supabase project for all products.** It would mix users and data of separate products.
- **Lock the whole story app.** The player is the part to show to visitors.

## Consequences

- A change to the forms is a release in the other repository, then a new address in the `catalog` here.
- Old password accounts, if there were any, log in with a code to the same address.
- Hosting needs more than sign-in: see [authentication.md](../product-modules/auth/authentication.md#before-the-site-is-hosted).
