# ADR-021: Credits, and a limit for paid requests

**Status:** Accepted
**Date:** 2026-12-24

## Context

Anybody can create an account, and a story costs real money: about 0.73 US dollars for a storyboard, an animated draft, some updates and a voice. Nothing counted this. Before a route that costs money is opened on a hosted site, one account must not be able to spend without an end.

## Decision

1. An organization has **credits**. One credit is 0.001 US dollars of model cost, and a cost is rounded up to whole credits for each request.
2. Each organization gets **3,000 credits a month**, about 3 US dollars, or 3 to 4 complete stories. The month is the calendar month in UTC. Prepaid credits can be added by hand.
3. At the limit the app **stops**: no paid request starts.
4. The tables and functions come from [`@emk/billing`](https://github.com/EMK-solutions/shared-packages), a versioned release of the shared packages. Its SQL is copied into `supabase/migrations/` and never edited there. The allowance is a migration of this repository.
5. **Each request to a service counts, not each run.** One answer of a model, one spoken piece and one transcription are one operation each. Before the request, the most it can cost is reserved. After it, the real cost is booked, also when the answer cannot be used. A request that cost nothing gives its credits back.
6. The organization of the person's **current workspace** pays. A guest of a workspace cannot start a paid request.
7. **When the credits cannot be checked, nothing starts** (503, after at most 3 seconds). When the booking fails after a paid answer, the person still gets the answer. The server tries three times and then writes one line to its log.
8. A model without a known price is refused while requests are counted. A model that runs on this computer costs nothing and is not counted. A cloud model that a local Ollama passes on has no known price.
9. On a dev server without the log-in nothing is counted. A production build always counts.

## Alternatives

- **Count each run.** A run asks a model up to three times, and a voice run goes on for minutes. The most that a whole run can cost is far above what it does cost, so a person with enough credits would be refused. A run that dies would lose everything.
- **A limit for each story.** Stories have no owner in the database yet, and a person can make any number of them.
- **Money instead of credits.** A price change of a service would show in every number, and the page would name our cost.
- **Only warn at the limit.** Anybody can sign up, so a warning protects nothing.
- **Let requests through when the check fails.** Then a database that does not answer means no limit.

## Consequences

- A run can stop after a paid answer, when the next one does not fit. It then ends with the error and with what it cost so far, as after any other failure.
- Reserved credits can refuse a request that would have fit. The message says how many credits it needs and how many are left.
- A process that dies loses at most one operation for each request that was running. Its reservation holds no credits after 30 minutes.
- The cost is an estimate from list prices. A request that ends without an answer can have cost money, and is not counted.
- The story app needs the secret key of the Supabase project, on the server only. One file reads it: `apps/story/src/lib/server/usage/request-meter.ts`.
- Not every paid request goes through the meter yet: the voice and the transcription call their service directly. They must be counted before they are opened on a hosted site.
- The limit is per organization, and every new account has one. It does not replace bot protection at the sign-up or a spending limit at the services.
