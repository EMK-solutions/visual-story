# KL6 report: full test round and tuning

Date: 2026-12-12 · OpenAI `gpt-6-luna` · phase: [P6-test-round.md](../P6-test-round.md) · earlier reports: [baseline](./baseline-report.md), [KL2](./kl2-report.md), [KL3](./kl3-report.md), [KL4](./kl4-report.md), [KL5](./kl5-report.md)

## Calls

| Set | Calls | When |
|---|---|---|
| `kl6-kl2`, `kl6-kl3`, `kl6-kl4` | 18, 10 and 12 drafts; 6, 3 and 4 notes | first round |
| `kl6-10b`, `kl6-10c` | kl4-10 twice more | first round |
| `kl6-r2` | 3 drafts (kl3-04, kl3-05, kl4-10), 5 notes (kl2-05, kl2-17, kl3-07, kl3-10, kl4-03) | after the tuning |
| `kl6-r3` | 2 drafts (kl3-10, kl4-03) | after the tuning |
| `kl6-r4` | 1 note (kl2-17) | after KL6.fix1 |
| `kl6-r5a`, `kl6-r5b`, `kl6-r5c` | 3 notes (kl4-12, moves) | after KL6.fix4 |
| `kl5-r2`, `kl5-r2-ks6` | 18 and 12 drafts | reused from KL5 |

69 of at most 70 planned calls. After the fixes of the review only these four notes were run with the model again.

## Drafts

| Briefs | Valid | First try | Median |
|---|---|---|---|
| KL2 (18) | 18 | 18 | 8.5 s |
| KL3 (10) | 10 | 8 | 12.6 s |
| KL4 (12) | 12 | 11 | 4.9 s |
| KL5 (18, reused) | 18 | 15 | 7 s |
| KS6 (12, reused) | 12 | 11 | 9.8 s |
| **All 70** | **70** | **63** | |

kl4-10 took a second attempt in both repeats. About 9,100 tokens in per attempt and 800 to 1,800 out; a second attempt doubles both. The runner records no price.

No overlap, cut-off or off-frame line in any draft. A judge (Sonnet) compared all of them with their briefs; 22 of the last 59 were also looked at as pictures. One was wrong in content (kl3-04); the layout fitted the brief in nearly all. The most frequent marks, and what was done:

| Mark | Cases | Outcome |
|---|---|---|
| Words without cards small in the frame | kl3-01, 02, 03, 09, kl4-11 and others | they grow with the room; before and after compared by the lead |
| Cards with icons in a row of 4 or 5: tiny labels | kl3-02, c03 | `icon-top` by default |
| Pauses around silent key snapshots, up to 3.3 s | kl4-10, kl3-08, c02 | at most 2.2 s |
| Bare names as say lines | kl3-10, kl4-10, kl5-06 | wording of the message and the guide |
| Headings, captions or pictures nobody asked for | kl3-05, kl4-03, kl4-05 | guide |
| A zoom sent to the wrong element by our message | kl3-04 | message |

The judge called some texts smaller than 24 px by eye. No measurement confirmed that; the lead saw small type, not unreadable type.

## Notes

13 in the first round: 7 applied, 2 applied with a flaw (kl2-05 lost a heading, kl3-10 turned a ring into a row), 1 partly and said so (kl4-12), 3 refused (kl2-17, kl3-07, kl4-03), all of them possible.

After the tuning the five weak ones ran again: kl2-05, kl3-07, kl3-10 and kl4-03 are right. **kl2-17 moved the logo and dropped the next key snapshot with its three items, and the checks accepted it.** Since then the model is asked once whether the note meant that, and the person always reads what is gone ("Removed: 2.2 upgrades (New press, Sensors, Safety gates)"). Nothing is put back by code: when the model gives the same answer again, it stands. The live repeat (`kl6-r4`) is right: the logo is top-left and the three upgrades are kept. The model added the say line "Northwind?" to the silent picture.

The five repeated drafts were right too: kl3-04 zooms into Genetics, kl3-10 and kl4-03 pass at once, kl3-05 has no invented captions. kl4-10 keeps its three "back to normal" pictures, which the brief asks for, and leaves the results only in the voice.

### Moves (set `kl6-r5a` to `kl6-r5c`, after KL6.fix4)

Three notes on kl4-12, all on the first attempt: "This should come first" on the last part moved it to the front with both other pictures approved and unchanged; "Put this in the safer habits part, before the habits" moved it there, and the emptied part went. "Move this to the top" changed nothing: the model took it as the top of its own part, and said so.

## Replay set

70 specs in `packages/story-core/src/__tests__/replay-specs/`, seven corrected by hand. They compile in `pnpm test` and must keep their layouts without overlap, cut-off or off-frame line.

## Not verified

- Motion by eye in the player.
- Other models than `gpt-6-luna`, and other fonts than Segoe UI.
