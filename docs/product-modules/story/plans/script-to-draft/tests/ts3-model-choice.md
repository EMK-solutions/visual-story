# TS3: which model drafts from a script

Date: 2026-12-14 · Master plan: [master-plan.md](../master-plan.md)

**Choice: `gpt-6.2-sol` for drafts from a script.** `gpt-6-luna` stays in the list and is still fine for briefs, where it was measured before ([KL6 report](../../key-snapshot-layouts/tests/kl6-report.md)).

The four scripts, estimated times, the guide of TS3.2, default reasoning effort. The lead read the specs; no picture was looked at and nothing was played.

| | `gpt-6-luna` | `gpt-6.1-terra` | `gpt-6.2-sol` |
|---|---|---|---|
| Price per million tokens, in / out | $0.10 / $0.50 | $1 / $5 | $2 / $10 |
| One draft, about | under $0.01 | $0.03 | $0.05, with a second attempt $0.08 |
| Waiting time of one draft | 28 to 82 s | 34 to 51 s | 23 to 56 s |
| S3 (long sentences) | 14 drafts: none on the first try, 7 or more needed three, 1 failed | 1 draft, first try | 2 drafts: first and second try |
| S2 and S4 | valid on the first try | valid on the first try | valid on the first try |
| S1 | valid on the first try | valid on the first try | valid, about half needed a second try |
| Pictures of S4, 14 segments | 10 to 12 | 9 | 8 |

- **Luna makes a picture for nearly every sentence.** In S4 each place (lamp, cable, screws) gets a picture of its own; Terra and Sol show the three side by side and let them come one by one. In S1 it puts six capabilities in one column.
- **Sol builds connected pictures**: zooms into an item, compares 400 m with 40 m in one picture, and lets a picture stay for a sentence that adds nothing new.
- **More thinking does not help Luna enough**: with effort `high` its drafts pass at once, and take 58 to 95 s, with the same many small pictures.
- All three keep the rule of the segment numbers.

Prices: [OpenAI pricing](https://developers.openai.com/api/docs/pricing), read on the same day. Not tried: `gpt-6.3-astra` ($8 / $40), Anthropic and Google models.

**Dev server:** calls that needed a second attempt answered 502 while the server ran on from before many edits of `story-core`. After a restart 8 of 8 calls came through. Restart `dev:story` after changes of the engine before a test round.
