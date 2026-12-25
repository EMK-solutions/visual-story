# Auth

> **Status:** `InProgress` (working with a local Supabase project; the hosted project is set up and has no own email sender yet)
> **MVP:** Yes

## Overview

People log in with a code that they get by email. There are no passwords. A new address gets an account at its first log-in. An organization and a workspace are created when the person first needs them, and stay hidden while there is one of each. Google and GitHub are built and switched off until their keys exist.

Both apps use the same sign-in, from the public package [`@emk/auth`](https://github.com/EMK-solutions/shared-packages). It holds the forms, the texts, the actions and the Supabase clients. This repository holds only the settings, the pages and the rules about what needs an account.

## Features

| Feature | File | Summary |
|---------|------|---------|
| Authentication | [authentication.md](./authentication.md) | Log in and sign up by email code, Google and GitHub, log out, what needs an account, organization and workspace, local setup, what to do before hosting |

## Future features

- Single sign-on (SAML, OIDC) and a second factor
- Invitations into a workspace. The shared package `@emk/accounts`, which holds the account tables, will bring them

### Before the site is hosted

None of these is started. The settings to make at that time are in [Before the site is hosted](./authentication.md#before-the-site-is-hosted).

- **Delete an account.** A person deletes the account with its organization, workspaces and content. It needs a release of `@emk/accounts` with a function for it, because two foreign keys stop the deletion today.
- **Bot protection.** Each new account gets its own monthly credits, so somebody who makes many accounts costs money. It has four parts:
  1. A check in the log-in form that a browser with a person asks for the code. Supabase supports Cloudflare Turnstile and hCaptcha. `@emk/auth` must pass the token of the check on. To be tested: codes by email, and the log-in with Google and GitHub, which its documentation does not name.
  2. Limits for codes: per address, per IP address and for the whole project. Supabase has them. Only the values must be chosen, with an own email sender.
  3. No accounts for throw-away addresses, with the Supabase hook that runs before an account is made.
  4. Fewer credits at the start, for example until the first payment, and a daily limit for all organizations together that stops paid requests.
- **A spending limit at each AI provider.** The last protection when all others fail. It is a setting at the provider, no code.

## Related modules

- [user-profile/](../user-profile/): dashboard and account management after the log-in
