# Auth

> **Status:** `InProgress` (built and working with a local Supabase project; there is no hosted project yet)
> **MVP:** Yes

## Overview

People log in with a code that they get by email. There are no passwords. A new address gets an account at its first log-in. An organization and a workspace are created when the person first needs them, and stay hidden while there is one of each. Google and GitHub are built and switched off until their keys exist.

Both apps use the same sign-in, from the public package [`@emk/auth`](https://github.com/EMK-solutions/shared-packages). It holds the forms, the texts, the actions and the Supabase clients. This repository holds only the settings, the pages and the rules about what needs an account.

## Features

| Feature | File | Summary |
|---------|------|---------|
| Authentication | [authentication.md](./authentication.md) | Log in and sign up by email code, Google and GitHub, log out, what needs an account, organization and workspace, local setup, what to do before hosting |

## Future features

- Bot protection for the email codes (needs a key from a hosted service)
- Single sign-on (SAML, OIDC) and a second factor
- Invitations into a workspace. The shared package `@emk/accounts`, which holds the account tables, will bring them

## Related modules

- [user-profile/](../user-profile/): dashboard and account management after the log-in
