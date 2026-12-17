<!-- Run 2026-12-17: Qwen 3.5 9B on Ollama (RTX 5080 laptop, 16 GB), guide l0 unchanged, pace by-content, set `local-qwen` in scripts/briefs/business.json. Blocker fixed before this run: the Ollama context window went from 16k to 32k (a second attempt was cut off midway). Run files in apps/story/test-runs/mixed/*qwen32k*. Report drafted by a sub-agent, counts checked by hand. -->

# Qwen 3.5 9B on 8 business stories: what it gave

**Status:** `Parked` (2026-12-17). The local model pipeline (Ollama, Qwen 3.5 9B) stays runnable but gets no work: we focus on capable cloud APIs. No repairs from section 4 are made for it. This report is the data to start from if it is picked up again.

Data: 8 files `*qwen32k-qwen3.5-9b*` (32k window), 3 attempts each. All 8 ended `ok: false`. The cloud model (gpt-6.2-sol) passed all 8 stories, 7 in one attempt and incident-handling in two (see section 3). Counts below exclude the scene heading lines (`Scene 1 "..." (free):`) that the checker prints before its faults.

## 1. Per story

"Faults" = fault lines the checker sent back. Format per attempt: faults / seconds / answer chars.

| Story | Attempt 1 | Attempt 2 | Attempt 3 | Better? | Total s |
|---|---|---|---|---|---|
| training-seats | 1 / 36 / 1543 | 1 / 28 / 1543 | 1 / 60 / 7102 | Fault changed: first "scene 1 speaks no segment", then "scene 2 starts with segment 3, next is 2". Answer grew, still invalid | 123 |
| release-stages | 20 / 134 / 18281 | 20 / 141 / 18281 | 7 / 87 / 18811 | Yes, in attempt 3 (missing x/y/w/h fixed). New faults: text too small, picture mostly empty, transition names unknown snapshot | 362 |
| support-board | 72 / 136 / 26488 | 72 / 150 / 26530 | 1 / 37 / 5374 | Worse. Attempts 1 and 2 are the same fault set. Attempt 3 is cut off: "not valid JSON" | 323 |
| hiring-steps | 1 / 73 / 14391 | 1 / 73 / 13502 | 30 / 73 / 10831 | Mixed. Attempts 1 and 2: "scenes end with segment 1, script has 7". Attempt 3 fixes that but shows 30 faults about missing x/y/w/h | 219 |
| order-to-cash | 10 / 60 / 13003 | 25 / 102 / 21446 | 1 / 215 / 45162 | Worse. Attempt 3 is a 45k answer that is not valid JSON | 377 |
| incident-handling | 92 / 70 / 15350 | 92 / 75 / 15350 | 92 / 78 / 15350 | No change. The answer is byte-for-byte the same three times (same size) | 222 |
| sprint-review | 15 / 25 / 3988 | 30 / 54 / 11461 | 15 / 63 / 12189 | Not really. The fault type changed from "unknown element" to "missing x/y/w/h" and back | 143 |
| weekly-warehouse-status | 41 / 66 / 15882 | 6 / 75 / 16934 | 2 / 70 / 15904 | Yes. Clear improvement. Last faults: one missing `opacity`, one "text too small" | 211 |

Summary: only 2 of 8 stories improved clearly (weekly-warehouse, release-stages). 2 repeated the same faults with no change (incident, and support-board attempts 1 and 2). 2 got worse or broke the JSON (support-board, order-to-cash). Time per story: 2 to 6 minutes. Tokens: 24k to 57k in, 3k to 24k out.

Earlier 16k data (11 files, `-qwen-qwen3.5-9b-...T23-2/3`, one story twice): same stories, same picture. Attempt 1 produced a full answer with 20 to 118 faults (or 58k chars of invalid JSON for sprint-review). Attempts 2 and 3 were mostly cut off after 180 to 1700 chars, so they show "not valid JSON". That is the context limit, which is why the 32k run was done. Nothing in the 16k data passed.

## 2. Fault kinds (all 648 fault lines of the 32k run)

| # | Kind (ids and numbers stripped) | Count | Share | Example |
|---|---|---|---|---|
| 1 | Snapshot state missing `x`, `y`, `width` or `height` (4 lines per element) | 420 | 65% | `Invalid project: story.snapshots.0.states.step-1.x: Invalid input: expected number, received undefined` |
| 2 | Panel child has no `box` and is not in `arrange` (child id is often "undefined") | 144 | 22% | `Panel "col-waiting": its child "undefined" has no "box" and is not in its "arrange".` |
| 3 | Snapshot has state for an element that does not exist | 52 | 8% | `snapshot "p3": state for unknown element "step-1"` |
| 4 | Transition names an unknown snapshot | 9 | 1.4% | `transition "t1": unknown snapshot "p1"` |
| 5 | Element uses a template that does not exist | 6 | 1% | `Element "step-1" uses the template "step", which does not exist.` |
| 6 | Design faults: picture too empty, text too small | 9 | 1.4% | `what is seen covers only 5% of the frame`; `text too small to read ... must be at least 80 high` |
| 7 | Segments out of order, missing or scene with none | 5 | 0.8% | `Scene 2 starts with segment 3, but the next segment to speak is 2.` |
| 8 | Missing `opacity` in state (3), answer not valid JSON (2) | 5 | 0.8% | `The answer is not valid JSON.` |

Kinds 1 and 2 are 87% of all lines. Kind 1 counts 4 lines per element, so it is "a few elements" repeated: about 105 element states. Kind 2 is mostly a few panels with the same problem (support-board, 72 lines per attempt, 2 attempts).

Not seen at all: build-step errors, invalid element `content` errors beyond the cases above, `arrange` or `fill` errors. The model hardly used those helpers (section 3).

## 3. What the answers look like

Valid-JSON final answers: 6 of 8. support-board and order-to-cash final answers are broken JSON (cut or syntax error), so I read their earlier shape from the fault lists only.

| Story | Scenes | Elements | Snapshots | Block use |
|---|---|---|---|---|
| training-seats | 3 | 9 | 3 | Text, panel; `build` on every snapshot |
| release-stages | 5 | 5 | 5 | Only drawings (1 per scene, each a rect + text diagram) |
| hiring-steps | 1 | 0 (they sit inside snapshots) | 5 | Template `process-step` with `use`/`with`, 5 snapshots, 6 transitions |
| incident-handling | 6 | 23 | 6 | Icon 6, text 12, drawing 5; no panels, no helpers |
| sprint-review | 1 | 0 (inside snapshots) | 6 | Text, figure, panel with icon; `build` at the top level |
| weekly-warehouse-status | 6 | 10 | 6 | Text 11, icon 3, figure 2, panel 3, 1 drawing, 1 shape |

Across them: no `arrange`, no `fill`, no `stagger`, no own `icons`. `use` appears only in hiring-steps. `build` in training-seats and sprint-review, put in the wrong place (sprint-review has it at the top level of the answer). Drawings are present in 3 stories, and are mostly plain rectangles with a label.

Does the structure follow the instructions?
- Right: one JSON object, `mode: "free"`, ids, `beats` with `speechSegmentId`, camera boxes 1920 x 1080, 16:9 snapshot cameras.
- Wrong place for elements: in hiring-steps and sprint-review the elements are inside each snapshot (`snapshot.elements`) not in `scene.elements`. That is why "state for unknown element" appears.
- Many scenes where one would do: one scene per segment (incident: 6 scenes, 6 segments; weekly-warehouse 6). The instructions say 1 to 6 scenes and "scenes take the next run of segments". This is legal, but the camera moves between scenes and nothing carries over, so it works like 6 separate slides.
- Copying speech: in incident-handling 6 of 12 texts are the spoken sentence word for word. In sprint-review the title text of every snapshot is the segment sentence (p1 to p4). In weekly-warehouse, release, hiring and training, the texts are short labels (0 copied). So it copies speech in about half of the stories.
- Tone: it sets `"tone": "dark"` on texts on the dark stage (training-seats, weekly-warehouse, sprint-review). The text is then dark on dark. The instructions say dark is only for light paper.
- Design: every picture usually reuses the same few boxes. In incident, `incident-icon` and `alert-icon` have the identical box (80,250,160,160). Release-stages has one big drawing per scene, no motion between element parts.
- Templates: hiring-steps wrote a valid-looking template but referred to a name it did not define ("step" vs "process-step").
- Panels: when it makes a panel, it writes children as strings or empty objects (`"children": [ {…"content": {}, "kind": "icon"}, "box" ]`). The word `"box"` ends up in the list as a child. That is where the "child undefined has no box" faults come from.

Comparison with the gpt answers of the same stories (hiring, incident, order-to-cash, release, sprint, support, training, weekly-warehouse; latest `helpers` / `helperwords` file):
- gpt always uses `templates` + `use`/`with` (5 to 20 uses per story, in 7 of the 8 stories) and a per-snapshot `arrange` in most pictures. It puts no x/y/w/h in `states` for arranged elements, so the faults of kind 1 and 2 do not exist for it.
- gpt answers have a `title` at the top; Qwen's valid answers have none (only 1 has a `palette`).
- gpt uses `connector` lines (incident, order-to-cash, sprint-review), `timing` on most transitions, `fill` (training-seats), `build` (one story), own icons (weekly-warehouse). Qwen uses none of these except `build` twice and `use` once.
- Sizes: gpt 9k to 20k chars, 1 to 4 scenes, 11 to 29 elements, 3 to 7 snapshots. Qwen is in the same size range (4k to 18k) but with 5 to 6 scenes or with 0 top-level elements.
- gpt passed (`ok: true`) all 8 stories, 64 to 188 s each.

## 4. Which faults are what

**A. Model not following the instructions (about 30% of lines, most of the real quality loss)**
- Elements placed under snapshots instead of scenes (kind 3, 52 lines; also explains part of kind 1 in sprint-review and hiring).
- Panel children written as strings or `{}` (kind 2, 144 lines).
- Template name mismatch (kind 5), transition ids that do not match snapshot ids (kind 4).
- Segment order and coverage (kind 7); one story spoke "segment 1 only" twice.
- Dark text on dark stage; speech copied into text; one scene per segment; hardly any helpers.
- Repeating the exact same answer three times (incident, support-board 1 and 2): the model does not use the faults it got.

**B. Format and size limit**
- 2 "not valid JSON" in the 32k run (support-board attempt 3: cut mid-string; order-to-cash: syntax error at line 1828 after 45k chars). The 16k run had many more of these.
- Attempts that get slower and longer (order-to-cash 60 s to 215 s, 13k to 45k chars) show the model runs out of room. It has 3 attempts and each call sends the full instructions again (24k to 57k input tokens).
- Missing `x/y/w/h` for 105 element states: partly a size problem (writing the same box twice, in `box` and in `states`, is long) and partly misreading the rule that `states` need all four fields unless arranged.

**C. Something the checker or the pipeline could accept or repair (no change to the instructions)**
- Kind 1 (65% of all lines): when an element has its own `box` and the snapshot state has only `opacity`/`draw`/`value`, the pipeline could fill the missing x/y/width/height from the element's `box` (or from the previous snapshot state). This is a single repair that would remove most of the 420 lines, including the "opacity undefined" ones. In incident-handling it is the only fault class, repeated 3 times.
- Kind 3: if `snapshot.elements` exists, the pipeline could move those elements up to the scene. Affects sprint-review and hiring-steps.
- Kind 2: a child that is the string `"box"` or has `content: {}` is junk; the pipeline could drop it, or give the child a box from the panel's size. Not a safe guess in every case, but the "undefined" ids show they are junk values.
- Kind 4: transition `fromSnapshotId` / `toSnapshotId` could be repaired by position (the nth transition goes from beat n to n+1) when the name is not found.
- Kind 7: "scene speaks no segment" or "scenes end with segment 1" can be repaired by splitting the beats by segment number; but the cause is usually a wrong answer, so repair would be a guess.
- Kind 8/JSON: a trailing cut-off answer could be closed (add the missing brackets), but nothing to fix when the cut is mid-string.
- Also: the checker repeats the same 4 lines per element. If the model got a short summary ("elements X, Y, Z lack x/y/w/h") instead of 105 lines, the retry prompt would be smaller. This may help a small model, since attempts 2 and 3 did not change anything for incident and support-board.

## Main findings

1. 0 of 8 stories passed with Qwen 3.5 9B (32k). gpt passed all 8 (7 in one attempt, one in two).
2. 87% of the faults are two kinds: missing x/y/width/height in snapshot states, and panel children without a box. Both look repairable by the pipeline.
3. Only 2 of 8 stories improved over the 3 attempts; incident and support-board repeat the same answer; order-to-cash and support-board break the JSON in the end.
4. The model ignores the helpers (`arrange`, `fill`, `stagger`, own icons) and uses plain text, icons, figures and a few rectangle drawings.
5. Several structural choices differ from the instructions: elements inside snapshots, one scene per segment, dark text on a dark stage, speech copied into text in about half the stories.
