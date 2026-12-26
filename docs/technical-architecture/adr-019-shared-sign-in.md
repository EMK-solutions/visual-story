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

## Alternatives

- **Keep the password forms.** They needed resets, strength rules and leak checks, and their return addresses were not checked safely.
- **Copy the forms into this repository.** Copies drift apart and miss security fixes.
- **One Supabase project for all products.** It would mix users and data of separate products.
- **Lock the whole story app.** The player is the part to show to visitors.

## Consequences

- A change to the forms is a release in the other repository, then a new address in the `catalog` here.
- Old password accounts, if there were any, log in with a code to the same address.
- Hosting needs more than sign-in: see [authentication.md](../product-modules/auth/authentication.md#before-the-site-is-hosted).
