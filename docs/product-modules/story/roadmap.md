# Story roadmap

> **Module:** Story playback
> **Status:** `InProgress`

This is the master plan from the motion engine to a product a business user can author with. Each milestone ends in a state that can be tested and tuned in the Script lab (`http://localhost:3001/lab`) or the editor before the next one starts. The user flow it serves is the [authoring experience](./authoring-experience.md).

| M | Name | Delivers | Testable via | Status |
|---|------|----------|--------------|--------|
| M0 | Concept and roadmap | [Authoring experience](./authoring-experience.md), this roadmap, [element library](./element-library.md), the verb vocabulary plan in [motion verbs](./motion-verbs.md#vocabulary-roadmap) | review | `Done` |
| M1 | Motion verbs v2 | timing windows (stagger); entrances and exits from a frame side, the centre or an element; lines that meet box edges and retract; `explain`; `focus`; `drill` renamed `zoom` (alias kept); `travel.drop` | lab scripts `focus-child`, `explain-layouts`; engine tests | `Done` |
| M2 | Element library v1 and nesting | nested elements: composites that move as one and can decompose; titled group box; kind registry and renderer registry; card family; `stat` with count-up; elbow connectors; verbs `decompose`, `recompose`, `count` | a lab script per element | `Done` |
| M3 | Outline → storyboard | outline guide and example in the lab; agent: outline → script; storyboard tab (static key frames per section, approve per section); static or print export of key frames | `/lab` (`q4-platform`), `/lab/storyboard` | `Done` |
| KS | Key-snapshot storyboard | [master plan](./key-snapshot-storyboard-plan.md): model providers (Anthropic, OpenAI, Google, Ollama) and a model comparison report, interim snapshots under each key snapshot, storyboard spec compiled by code (the first format, with its pattern catalogue, was replaced by spec v2 in KL2), engine capabilities for four example briefs, revision loop from notes | `/lab` | `InProgress` |
| KL | Key-snapshot layouts | [master plan](./plans/key-snapshot-layouts/master-plan.md): spec v2 with a title region, atomic layouts, `via`, `others`, widths and cells; the `place` verb; tier 1 and 2 layouts; brief sets on OpenAI ([vocabulary](./plans/key-snapshot-layouts/vocabulary.md)). 13 layouts, numbers, captions, status and highlights; 70 of 70 test briefs valid in the [last round](./plans/key-snapshot-layouts/tests/kl6-report.md). Later: [Layouts, later](#layouts-later) | `/lab` | `Done` |
| M4 | Animate per section, review mode | motion pass per section; approve and lock; regenerate one section with alternatives; rollback (script versions); D1 presenter notes and D1r review moved to [Playback modes](#playback-modes) | `/lab` | `ToDo` |
| M5 | Editor prototype | projects and scripts stored in **localStorage** (Supabase with RLS later); opened in the editor; a step-list editor instead of raw JSON; content edits on the frame, such as a status list kept current in two clicks ([UC-LIST-010](./use-cases/lists-and-bullets.md#uc-list-010-edit-a-status-list-in-place)) | editor | `ToDo` |
| M6 | Voice | Split: voice sync (`VS0` to `VS3`), then text to speech, your own audio and your own video. See [Voice](#voice) and [Main scenarios](#main-scenarios) | player | `InProgress` |
| M7 | Multi-topic projects | several storylines in one project (schema 3, `Project.stories[]`); topic menu; bridges between topics; replaces the hard-coded story groups | player, editor | `ToDo` |
| FA | Frame areas (spec v3) | [Frame areas](#frame-areas): named, nested areas of the frame with roles (header, main, aside, nav, footer), arrangements, diagrams and move presets, free placement in any area; one format for layouts and free scenes ([concept](./frame-areas/README.md), [ADR-008](../../technical-architecture/adr-008-frame-areas.md), Proposed, [plan](./plans/frame-areas/master-plan.md)) | `/lab`, gallery | `InProgress` |
| PS | Product story | [Product story](#product-story): an animation that presents VisualStory, built part by part, each as a hand-made ideal and as a model's draft | player, gallery | `ToDo` |
| PB | Playback modes | [Playback modes](#playback-modes): *Review* (skim the motion, skip still moments, from one key frame to another or the whole project), *Present* (live, click to the next key snapshot, sound optional), stories without speech. Takes over D1 and D1r from M4 | player | `ToDo` |
| TM | Text measure and project fonts | [Text and fonts](./text-and-fonts.md): project fonts (self-hosted, Inter by default), a text measurer passed into the engine, the browser measurer, stories with areas laid out in the browser, heights from content, overflow, live text edits, panel types and size rules ([ADR-009](../../technical-architecture/adr-009-text-measure-and-fonts.md), Proposed, [plan](./plans/text-measure/master-plan.md)). Done: P1 fonts, P2 seam, P3 browser measurer, P4 layout in the browser and the drift check, P5 stats, composites, styled texts and diagrams measured, P6 heights and overflow, P7 live text edits in the player's inspector, P8 panel types and size rules; P9 (reflow to other ratios) dropped; next: manual tests and feedback. Later: [Text measure, later](#text-measure-later) | player, `/lab` | `InProgress` |
| TX | Text effects | [Text effects](#text-effects): key words that flash up during speech and may stay, then the usual text effects, as one `text` effect field the timeline samples during a hold | `/lab` | `ToDo` |
| LM | Local model | Stories drafted by a local model (Ollama, Qwen 3.5 9B). One round on 8 business stories: none came out without faults, while the cloud model passed all 8 ([report](./plans/mixed-mode/local-model-qwen.md)). Runnable, no further work: the focus is on capable cloud APIs | `mixed-run --provider ollama` | `Parked` |
| SB | Storyboard studio | [Storyboard studio](#storyboard-studio): a page where the author sets the goal and the look (style, pace, colours, font), writes the story as scenes with their speech, gets a **storyboard** (key frames, key visuals, a transition hint into each frame; rough play made by code) or an animated draft, and steers the storyboard with notes, approvals and versions on the [review page](./storyboard-review.md) ([doc](./storyboard-studio.md), [ADR-010](../../technical-architecture/adr-010-key-frames-first.md), Proposed, [plan](./plans/storyboard-studio/master-plan.md)) | `/create` | `InProgress` |
| RS | Room for a speaker | [Room for a speaker](./speaker-room.md): 16:9 and 9:16 stories with a layout per picture for a talking head (a placeholder until video is supported), and animated changes between layouts ([ADR-015](../../technical-architecture/adr-015-speaker-layouts.md), [plan](./plans/speaker-room/master-plan.md)) | player, `/create` | `Done` |
| Later | Import and AI input | source document → suggested outline (AI); PPT import → outline and key frames that keep the main visuals | `/lab` | `ToDo` |

## Main scenarios

The product will support three scenarios. All three need the same base: a voice with a time for every word drives the story. Details and the service comparison are in the [voice master plan](./plans/voice-sync/master-plan.md).

| # | Scenario | Voice comes from |
|---|---|---|
| **S1** | **Bring your video**, typically a talking head. The product animates around it: beside the video, video in a corner, other modes. The room for it is built ([room for a speaker](./speaker-room.md)) | Sound extracted from the video |
| **S2** | **Bring your audio** with its script; like S1 without a video, or using only the video's voice | An uploaded file |
| **S3** | **Bring your text: the main focus.** The product animates a text script, possibly with AI help. The voice is generated while the content is tuned. At the end the user keeps it, or records the same script: the scenes stay, the timing follows the new voice | Text to speech, then optionally the user's recording |

Order of work: voice sync (`VS0` to `VS3`, the second half of S3), more use cases if the tests show a need, text to speech (completes S3), your own audio (S2), your own video (S1).

## M2 increments

M2 ships in three parts, each with its own lab demo:

| Part | Delivers | Demo | Status |
|------|----------|------|--------|
| M2a | Kind registry (`kinds.ts`); `Element.parentId` with child states relative to the parent, resolved to world boxes by the timeline; `detached` children that move in world space; `group` kind with a title child; children laid out inside their composite by the builder; a composite's size comes from its children (never squeezed, may be wider than the frame); lines between any two elements except an element and its own ancestor | `uc-struct-005`, `nested-focus` | `Done` |
| M2b | Composite `card` (variants `icon-left`, `icon-top`, `icon-title-body`, `title-only`; written inline in a script, its parts become children); `text` styles `title` and `body`; `decompose` / `recompose`; every verb accepts nested ids (the element leaves its composite) | `uc-struct-006`, `nested-focus` | `Done` |
| M2c | `stat` with `ElementState.value` and `count`; `list` (rows as children) and `chip`; elbow connectors; `icon-label` and `detail` in scripts compile to cards; card `status` and `flag` | `uc-data-001`, `uc-data-002`, `uc-list-003`, `uc-struct-004` | `Done` |
| M2d | Card `align` (icon-top centres its text) and `iconShape` (`circle`, `rounded`, `square`, `outline`, `plain`); `connect` verb (lines in their own beat); `reshape` `area`; no line drawn to an end outside the view (design rule 7, `offFrameConnectors`); UC-STRUCT-005 demo reworked | `card-styles`, `uc-struct-005` | `Done` |

## M3 increments

| Part | Delivers | Demo | Status |
|------|----------|------|--------|
| M3a | Outline format and parser (`authoring-outline.ts`: `parseOutline` with line-numbered issues, icon and focus checks, at most 8 beats per section; `outlineToPrompt`); the doc's example as `Q4_PLATFORM_OUTLINE` | `authoring-outline.test.ts` | `Done` |
| M3b | Outline → script: `generateScript({ outline })` keeps one scene per section and one beat per `say` line (`outlineShapeIssues`, sent back to the model like engine issues); `/api/story-agent` takes `{ outline }`; `compile-script --outline`; `/story-agent <file.outline.md>`; the guide's "Writing from an outline" section and rule 3 per scene; the lab's *Outline* panel | `q4-platform` | `Done` |
| M3d | Brief → outline: the lab's *Describe* step drafts an outline from free text (`generateOutline`: JSON draft checked by `checkOutlineDraft`, issues sent back, up to 3 attempts; `formatOutline` renders the outline text); [outline authoring guide](./outline-authoring-guide.md); `POST /api/outline-agent`; the lab's side panel as collapsible steps (Describe, Outline, Quick script, Script) with *What an outline can show* | `generate-outline.test.ts` | `Done` |
| M3e | Outline → script always plays: `outlineToScript` builds a baseline script from the outline (no model); the agent receives it and improves it, and gets it back as a fallback when none of its scripts plays | `from-outline.test.ts` | `Done` |
| M3f | Lab test log: each *Draft outline* is a run (brief, outline, auto-generated script, manual regenerations, storyboard review, rating, feedback, guide versions) in `apps/story/test-runs/<set>/`; *Test runs* panel with *New test set* | `/lab` | `Done` |
| M3g | Storyboard review per key frame (*Approve* / note / *Needs changes* per frame, *Approve the rest*); entries carry section, frame, line and note for a later agent revision; the storyboard scrolls apart from the side panel; feedback saves on blur and page hide | `/lab` | `Done` |
| M3c | Lab *Storyboard* tab: key frames per section with their lines; *Approve* / *Needs changes* with a note, saved in `<name>.review.json`; *Changed since review* when a section's script changes; *Print view* (`/lab/storyboard`, A4 landscape) | `q4-platform` | `Done` |

## Use cases per milestone

The [use-case catalogue](./use-cases/README.md) lists the presentation situations the product must handle, and each case's `Milestone` field says when it is (or will be) supported. Its [implementation sequence](./use-cases/README.md#implementation-sequence) orders the demos:

| Wave | Milestone | Use cases it unlocks |
|------|-----------|----------------------|
| W1 | M1 (`Done`), demos only | Bullets one at a time, icon bullets, overview → zoom and back, overview → focus → parts, main item and parts, hub and spoke, steps with arrows, cycle, inputs → outputs, title, chapter change |
| W2 | M2 | Status bullets, sub-bullets, numbered steps, big number, KPI row, titled containers, card → header |
| W3 | Later (verbs) | Highlight one, status change in place, before and after, two columns, timeline, return to overview, agenda revisited |
| W4 | Later (widgets) | Bars, progress, funnel, org chart, swimlanes, roadmap lanes |

KL covers W3's highlight one, before and after, two columns, timeline and return to overview, and W4's org chart.

## Text effects

Text that moves *during* a line, rather than between stills. Built on the hold sampling that typing uses since KS4e (`ElementState.typing`, sampled by `stateAt` while the still's line is spoken). A word-by-word reveal was tried in KS4e and dropped for a whole sentence: it did not feel smooth. Its better use is below (key words).

| Effect | What the audience sees | When to use it | Notes |
|---|---|---|---|
| **Typing** (built, KS4e) | A text typed in letter by letter while its line is spoken, complete just before the line ends | A question or a statement that opens a scene | `reveal: typing` on a `center` item with `look: text` |
| **Key-word flash** | Key words or a short message pop up on screen at the moment they are spoken; each either fades again or stays and builds a short summary | Stressing two or three key words in a long line; a takeaway that builds up word by word | Needs word timing: estimated from the line first, from TTS or recorded-voice alignment in M6. The spec names the words (`flash: faster, cheaper`) |
| **Fade or rise in by line** | Each line of a multi-line text fades or rises in, one after the other | Body text, quotes, short lists without bullets | Line breaks measured by the renderer; the engine only gives the share shown |
| **Highlight / underline** | A marker sweeps under or behind one phrase of a text already on screen | Pointing at one phrase while the speaker explains it | A text range plus a colour; draws like a connector (`draw` 0 → 1) |
| **Emphasis pulse** | One word briefly scales up or changes colour, then settles | A single stressed word | Short, so it reads as stress and not as motion |
| **Replace / morph** | One word or number changes into another in place (old out, new in) | Before → after, "from weeks to days" | The text keeps its box; only the changed span animates |
| **Strike-through** | A line crosses out a word, often followed by its replacement | Myths, "not this, but that" | Pairs with replace |
| **Scramble / decode** | Letters cycle before they settle on the text | A reveal moment, product names; use rarely | Deterministic (seeded by the element id), since playback is a pure function of time |
| **Count-up in text** | A number inside a sentence counts up | Numbers in a sentence rather than a `stat` card | Reuses `ElementState.value` |

Rules for all of them: the effect never changes the text's box (no reflow, no layout jump); it finishes before the line ends; a still in step mode and the storyboard show the finished text.

## Layouts, later

> If [ADR-008](../../technical-architecture/adr-008-frame-areas.md) is accepted, [frame areas](#frame-areas) cover the footer region, the band across the frame, the sidebar on the right, more than one level in the title and free placement. The rest of this list moves into the FA plan; spec v2 itself gets no new fields.

What the [storyboard spec](./plans/key-snapshot-layouts/vocabulary.md) can't say yet, from the KL plan and its [test round](./plans/key-snapshot-layouts/tests/kl6-report.md). In the order of use expected; nothing is planned yet. All `ToDo`.

| Topic | What the author could ask for | Notes |
|---|---|---|
| **Size of one item** | "Make the goal smaller and put it in the corner", "the warehouse in the middle is the biggest" | `bigger` names one item today; a `smaller`, and `bigger` for the middle of `sides` |
| **Status that changes** | "When I say it, mark Applications as done" | A status is fixed for the story today; needs a status per key snapshot |
| **Footer region** | A source line, a date or a page topic at the bottom of every picture | The same mechanism as the title region |
| **Band across the frame** | "A thin strip at the top with the release name" | A title with a full-width surface |
| **Bars** | Three to six values compared by length | DATA-003; a new element kind |
| **Funnel** | Stages that narrow | A `sequence` down with falling widths |
| **Pacing and entrances** | "Let this one drop in", "hold it for five seconds" | The engine has both; the spec would name a few styles, not seconds |
| **Sidebar on the right** | "The picture on the right, the list on the left" | `sidebar` with a side |
| **Plain lines in `sides`** | "Lines without arrows" | Today arrows or no lines |
| **`via: back` with a new title** | Back to the overview under another heading | Today `move on`, or `back` with the old title |
| **More than one level in the title** | Columns or a grid inside the title | The engine can nest regions |
| **Free placement** | Exact positions | Rare: briefs ask for grid cells, which `at` covers. Anchors before coordinates |
| **Badges** | "New", "Most popular" on a card | Beside the status chip |
| **Other providers** | The same briefs on Anthropic, Google and Ollama | The runner takes `--provider`; only `gpt-6-luna` was measured |

Open technical points of the KL plan: "Open, for KL6" in [P4-tier1.md](./plans/key-snapshot-layouts/P4-tier1.md) and [P3-via.md](./plans/key-snapshot-layouts/P3-via.md), without those marked as done.

## Free-scene helpers, later

The helpers of a free scene (`slots`, was `fill`; `stagger`; [mixed-mode plan](./plans/mixed-mode/business-set-plan.md)) write boxes and timings a model would otherwise write by hand. Candidates, when stories show they are needed often:

| Helper | What it would make | Options it needs | Status |
|---|---|---|---|
| **Breakdown** | One element shows what is inside it | Parts hidden or already there at the start; where the opened element goes (stays, grows in place into a box that holds the parts, centre, one half); where the parts go (inside it, below, beside, around in a ring); the others (stay where they are, dimmed or not; make room; leave); lines (none, elbow, straight); several in one story, in their own part of the frame (two items, left one opens, then the right one); a ring with its own options (arrows around the circle, their heads, the circle drawn as a line). A first `open` helper with one form (the opened one at the top, its parts in a row below, the others in a side strip) was used by no model and taken out on 2026-12-17; the guide shows how to write the most common form by hand | `ToDo` |
| **Dim the others** | Everything but the named elements fades back in one picture | A level, and which elements stay bright | `ToDo` |

## Maps

Master plan: [story maps](./plans/story-maps/master-plan.md). Decisions: [ADR-004](../../technical-architecture/adr-004-story-maps.md). Product doc: [maps](./maps.md).

| M | Name | Delivers | Testable via | Status |
|---|------|----------|--------------|--------|
| MP0 | Use cases and decisions | Map use cases, acceptance pattern, data sets, ADR-004 | `pnpm check` (use-case checker) | `Done` |
| MP1 | Highlight and colour | Kinds `map`, `region` and `legend`, `western-europe` with 13 countries, the verb `highlight` (light up, step back), colour by value with a legend, maps on a light background | `/lab` demos `uc-map-011`, `-001`, `-002` | `Done` |
| MP2 | Markers, zoom and numbers | Markers by longitude and latitude, deep zoom into a country, up to three numbers beside it | `/lab` demos `uc-map-012`, `-003` | `Done` |
| MP3 | Regions, continents, country as legend | `ch/cantons`, `world`, a country opens into its regions (`open`), a country leaves the map and becomes the legend (`decompose` into a corner), the next country takes its place (`swap`) | `/lab` demos `uc-map-007`, `-004`, `-005`, `-006` | `Done` (the product owner's own test is open) |
| MP4 | Angled view | Tilted map, raised countries, upright labels (2.5D, still SVG): `tilt`, `raise` on `highlight` | `/lab` demos `uc-map-009`, `-010` | `Done` (the product owner's own test is open) |
| MP5 | Optional extras | A photo inside a country (`photo` on a region), a second country's regions: `de/laender` | `/lab` demos `uc-map-008`, `map-photo`, `map-states` | `Done` (the product owner's own test is open) |

## Voice

Master plan: [voice-driven stories](./plans/voice-sync/master-plan.md). Decisions: [ADR-005](../../technical-architecture/adr-005-voice-drives-the-story.md). Product doc: [voice](./voice.md).

| M | Name | Delivers | Testable via | Status |
|---|------|----------|--------------|--------|
| VS0 | Scenarios, use cases, data sets | The three scenarios, voice use cases, acceptance criteria, transcripts as test data, ADR-005 | `pnpm check` (use-case checker) | `Done` |
| VS1 | Record and transcribe | A recorder in the Script lab, cloud transcription, word times | `/lab` | `Done` |
| VS2 | Pictures and captions follow the voice | Word matcher, optional `Project.voice`, the timeline reads it, captions, a media clock in the player. Built; the test round with real recordings comes with VS3 | `/lab`, demos `uc-voice-001` and `-002` | `InProgress` |
| VS3 | Items follow words inside a sentence | When one line names two or more new items of the same kind, each gets a time window around its word. The test round is still to come | `/lab`, demo `uc-voice-003` | `InProgress` |

### Voice, later

`ToDo` and not planned yet, unless the notes say otherwise.

| Topic | What it adds | Scenario | Notes |
|---|---|---|---|
| **Your recording replaces a generated voice** | The scenes stay, the timing follows the new voice | S3 | `Done` in the studio: [My recordings](./studio-voice.md#my-recordings). In the Script lab mostly built by VS2 |
| **Bring your audio** | Upload a file with its script | S2 | `Done` in the studio: [Add files](./studio-voice.md#add-files) |
| **Bring your video** | Video as an element, with placement modes | S1 | The studio takes the sound of a video and keeps the file; showing it is a plan of its own. Placement: [room for a speaker](./speaker-room.md) |
| **A story from a transcript** | A story drafted from what was said | S1, S2 | `Done` in the studio: [Script from recordings](./studio-voice.md#script-from-recordings) |
| **The speaker leaves the script** | Matching when the words differ a lot from the lines | all | |
| **Choose what plays during which words** | The author says which part of the animation plays during which phrase or words, and what stays on screen afterwards. Example: the photo, video and question icons all appear during line 1 and stay while line 2 is spoken | all | Asked by the product manager on 2026-12-13. A script can already write the example (tried 2026-12-13): a `place` step with `reveal: "together"` brings all three icons in line 1, and a second `place` step with the same picture keeps them during line 2. They follow their words when the line names two of them. What is missing is **choosing the words**: the question icon, which line 1 does not name, comes together with the video, and the photo comes as the line starts, because the stage would be empty until its word. [ADR-005](../../technical-architecture/adr-005-voice-drives-the-story.md) says how the author's choice would fit in |
| **Text typed at speaking pace** | Text that appears as the voice speaks it | all | |
| **Key-word flash** | Key words pop up as spoken | all | See [Text effects](#text-effects) |
| **Re-recording a single line** | Replace one line of a recording | S3 | |
| **Other languages** | Voice and transcript in languages other than English | all | |

## From script to draft

Master plan: [script to draft](./plans/script-to-draft/master-plan.md). Decisions: ADR-006 (written in TS0.5). Product doc: [script to draft](./script-to-draft.md). The generated voice (text to speech) is built here, not under [Voice, later](#voice-later).

| M | Name | Delivers | Testable via | Status |
|---|------|----------|--------------|--------|
| TS0 | Cases, test scripts, voice trial | Use cases UC-VOICE-004 to 007 and the stories US-TXT-001 and 002 with criteria, four test scripts, a trial of the speech service, ADR-006 | `pnpm check` (use-case checker) | `Done` (PR #51) |
| TS1 | Voice from a script | Segments from a script, a generated voice, a time per segment, *Use my script* in the Script lab | `/lab` | `Done` |
| TS2 | Pictures that stay while the speech goes on | Several speech segments per picture, also during a camera move; demos `uc-voice-005` to `-007`. Built; the *eye* criteria are still open | `/lab`, demos `uc-voice-005` to `-007` | `InProgress` |
| TS3 | The AI makes the draft | A draft animation from the segments of a script, with revisions that keep the words, and a test round. The drafts of the test round were accepted ([report](./plans/script-to-draft/tests/ts3-drafts.md)) | `/lab` | `Done` |

### Left for the fine-tuning plan

Not planned yet. All `ToDo`.

| Topic | What it adds | Notes |
|---|---|---|
| **Visual assets** | Seeing and changing the visual assets of a draft, and adjusting timing | |
| **Script and pictures side by side** | Script and pictures in one view, with the visual prototypes to choose from: two columns, document with margin, text beside a stage, scene cards | They are about editing; with real drafts from TS3 they will be easier to judge |
| **Say what to show** | Saying per segment what should be shown, and linking words to new or existing items | |
| **Sentence across scenes in step mode** | Step mode that plays a sentence to its end across scenes | Step mode stops at the last picture of the first scene today |
| **Transitions over several segments** | Transitions without a camera move that span several segments | |

## Storyboard studio

Doc: [Storyboard studio](./storyboard-studio.md). Decision: [ADR-010](../../technical-architecture/adr-010-key-frames-first.md) (Proposed). Plan: [master plan](./plans/storyboard-studio/master-plan.md), phases P0 to P6. It is step BZ.5 of the [business-set plan](./plans/mixed-mode/business-set-plan.md#3-key-frames-first-then-animation-with-assets-and-variants).

| Part | Delivers | Testable via |
|---|---|---|
| P0 | Product doc, ADR-010, this section | review |
| P1 | Theme presets, style and pace presets with editable text, the storyboard document and its storage | engine and route tests |
| P2 | The `/create` page: brief and look, scenes and script | `/create` |
| P3 | Key-frames mode: answer, checks, rough motion, guide and route | engine tests, runner |
| P4 | Storyboard view: key frames, key visuals, rough play (since SR the [review page](./storyboard-review.md)); the animated draft from the studio | `/create` |
| P5 | Notes, approvals, update with fixed input, versions | `/create` |
| P6 | Test round: storyboard against animated draft | [report](./test-plans/storyboard-studio-round1.md) (round 1, 2026-12-19: cost and time criteria failed, a storyboard 1.14 times an animated draft and 182 s median; updates 4 of 4 kept) |

### Studio steps and scene by scene (SS)

`Done`. Plan: [studio steps and creation scene by scene](./plans/studio-steps/master-plan.md) (product owner, 2026-12-22). Decision: [ADR-014](../../technical-architecture/adr-014-key-frames-scene-by-scene.md). Two pull requests: the pages, then scene by scene. Open: the product owner's look at new scenes.

| Part | Delivers | Testable via | Status |
|---|---|---|---|
| P0 | Plan, ADR-014, product doc, this section | review | `Done` |
| P1 | New sample pictures for Colours and Style (built; the product owner chose them) | engine tests, canvas | `Done` |
| P2 to P4 | The top row of Review on all steps, the steps **Brief, Script, Create, Review**, new Brief, Script and Create pages (built) | `/create` | `Done` |
| P5 to P6 | Key frames for ticked scenes with the rest kept, scene states, *Apply new look* (built) | `/create` | `Done` |
| P7 | Paid trial and close | [report](./test-plans/studio-steps-trial.md) (all runs kept, no kept frame changed, USD 0.265) | `Done` |

### Storyboard studio, later

All `ToDo` and not planned yet, except *Updates that send only what changed* and *Scenes during creation*, which are `Done`.

| Topic | What it adds | Notes |
|---|---|---|
| **Animate approved scenes** | The author selects consecutive approved scenes and presses *Animate*: the model adds interim pictures, moves and timing, with the key frames and key visuals as fixed input | The next plan, after SB |
| **Scenes during creation** | The author starts with a few scenes, then adds, edits and reorders scenes while working; only the ticked scenes are made, with the other key frames kept | `Done` in [Studio steps and scene by scene](#studio-steps-and-scene-by-scene-ss) ([ADR-014](../../technical-architecture/adr-014-key-frames-scene-by-scene.md)). Splitting a scene is not in that plan |
| **Scene breakdown by AI** | The author describes what to present ("an intro, then the three pillars, then the plan") and the AI proposes scenes, each with a title, what it shows and a first speech; the author edits the proposal in step 2 | Close to the brief → outline path of the Script lab (`generateOutline`) |
| **Directions** | Two or three looks, one hero frame each, before the storyboard ([ADR-010](../../technical-architecture/adr-010-key-frames-first.md) option C) | When the look is the open question |
| **Variants of a story** | Wide and tall, or several looks, of one script | `Done`: [story-variants.md](./story-variants.md) |
| **Alternatives of a frame or scene** | Two or three alternatives to choose from instead of one update | After *Animate approved scenes*; [sketch](./plans/story-variants/master-plan.md#alternatives-of-one-key-frame) |
| **Direct edits** (texts done 2026-12-27, [TE](./plans/text-edits/master-plan.md)) | Small changes on a frame without the model: a word, an icon, a colour, a key visual swapped | Overlaps the fine-tuning topics of [From script to draft](#left-for-the-fine-tuning-plan). The selection of the [review page](./storyboard-review.md) will carry them |
| **Updates that send only what changed** | The model answers an update with the changed frames and elements instead of the whole storyboard, and code merges them into the base answer | Meant to make updates cheaper and quicker: the update of a seven-frame story took 195 s and USD 0.33 on 2026-12-21. `Done`: [plan](./plans/storyboard-updates/master-plan.md) (product owner, 2026-12-22), with earlier notes going along and progress shown; in the [trial](./test-plans/storyboard-updates-trial.md) the repeated updates wrote 38% fewer output tokens per answer, took 28% less time and cost 30% less, and AC-SR-003-4 of the [review page](./storyboard-review.md) was met |
| **Long storyboards do not fit one answer** | Create a storyboard that is longer than one answer of the model can hold | One answer may have 16,000 tokens. 13 segments took 9,759, so creating a storyboard should stop fitting somewhere above 20 segments |
| **Copy notes that were not applied** | Notes an update did not apply are copied to the new version, so the author need not write them again | A new update version starts with no notes |
| **A text that changes its number** | An update can number the texts of a card or a heading anew. The comparison then finds no match: a note on it gets no *Check*, and an unchanged fixed frame can be refused, which costs a paid resend | `matchKey` in `key-frames/compare.ts`; found in the review of SR P1 (findings 4 and N2), older than that plan |
| **Brand kit** | Own colours, logo and fonts; an approved key-visual sheet reused in later stories | Themes become editable here |
| **Voice in the studio** | Generated voice, own recordings and videos, a script made from recordings | `Done`: [studio-voice.md](./studio-voice.md), [plan](./plans/studio-voice/master-plan.md) |
| **Make storyboards cheaper and faster** | A storyboard cost 1.14 times an animated draft and took 182 s (median) in [round 1](./test-plans/storyboard-studio-round1.md#findings-for-the-lead). Cut the key-frames guide to what a storyboard uses (no motion, timing, move presets or animated answer format), fewer retries (the hint's `keeps` rule caused 23 faults and 2 retries on its own: titles listed as kept at a scene change), a cheaper model for storyboards; measured in round 2 | Decides AC-SB-003-5 and ADR-010 |
| **Finish round 1 or run round 2** | Complete the missing stories (`order-to-cash`, the `hiring-steps` draft, update and judges, the roadmap's draft) or a new round of six, with a cap of about USD 5 (round 1 stopped at USD 3 with 3 of 6 stories complete) | `storyboard-round --run <stamp>` continues a round |
| **Update estimate** | The summary before an update shows time and cost from measured updates; round 1 measured 668 output tokens and 7.62 s per answer and segment (four updates, one per story) | Today the update has no estimate |
| **A contrast check** | A still fault for text too dark on a dark panel (or too light on a light one); both `bad` judge verdicts of round 1 were near-black text on dark panels | Also check the tone key-frames assembly gives text on cards |
| **Raise the animated estimate basis** | Refresh `ESTIMATE_BASIS.animated` (534 tokens, 7.15 s per answer and segment) from newer runs: round 1's drafts wrote 747 to 839 tokens, and two of three cost more than the estimate's "most" | |
| **Descriptions in parts** | A scene as a list of parts, each with words and a description | Later than [SS](./plans/studio-steps/master-plan.md) |
| **Default look** | A new storyboard takes its look from the user's settings or last use | Today every new storyboard has the same default look |
| **Colour samples per style, and what each colour means** | Colour samples drawn for each style; an explanation of each colour that the author can expand | Later than [SS](./plans/studio-steps/master-plan.md), which adds two neutral colour samples |
| **Italic text** | Italic words in stories | The stage has no italic font files |

## Frame areas

Concept: [frame areas](./frame-areas/README.md), with [terms](./frame-areas/terms.md) and [versions and migration](./frame-areas/migration.md). Decision: [ADR-008](../../technical-architecture/adr-008-frame-areas.md) (Proposed). Plan: [master plan](./plans/frame-areas/master-plan.md) (phases P0 to P7; FA1 to FA5 below are its P2 to P7). Status `InProgress`.

**Goal.** A model places elements in areas it names itself, in any grid, nested up to 3 levels, and the engine gives each area behaviour by its role. Free pictures stay for cinematic scenes, and free boxes can sit in any area. One format, spec v3, replaces spec v2's two regions and 13 layouts and the separate free answer.

| Part | Delivers | Testable via |
|---|---|---|
| **FA0 Concept** | Concept, terms, ADR-008, migration marks; the product owner's review | review |
| **FA1 Engine areas** | `story-core/src/areas/`: types and schema, area templates and the grid parser, the resolver (track sizes with `%` and `auto` from the contents; `measureLayout` unchanged), the role registry, contents per leaf (six arrangements and free boxes), keep or replace by role, backdrops and dividers, `Snapshot.areas`, checks per area; free scenes take pictures with areas (P3, built, in review). The free helpers (`arrange`, `fill`, `build`, `stagger`, templates) moved into story-core (P2, done). `Element.anchor: "view"` in the timeline, set by the engine for `header`, `nav`, `footer` and corner pins (P5, built, in review) | engine tests |
| **FA2 Reference set by hand** | The twelve first-wave stories of [migration.md](./frame-areas/migration.md#first-wave-the-v3-reference-set-proposed) written in v3 by hand: the acceptance tests of FA1. All twelve built, in the player's parked section *Static-slide presets* and as gallery versions `v3-hand`: part 1 (rows 1, 2, 3, 4, 7, 11) in P4, part 2 (rows 5, 6, 8, 9, 10, 12) in P5 (in review) | player, gallery |
| **FA3 Diagrams and move presets** | `timeline`, `tree`, `flow`, `hub`, `cycle`, `in-out` with their lines; `walkthrough`, `pin`, `dim`, `lit`, the compact look in `aside` and `nav`, the title morph (`texts`); derived moves per area. Built in P5 (in review); the camera `zoom` preset and the check that one element leads in `main` wait for the guide | engine tests, player |
| **FA4 Guide and runs** | The spec v3 guide (replacing the mixed guides); model drafts of the reference set, then the business set; gallery and judge against the free versions. Guide, route, runner and the first round (ten drafts, judged) done in P6, in review: [report](./test-plans/frame-areas-v3-drafts.md) | gallery, key frames |
| **FA5 Retire** | Spec v2 versions leave the player and the gallery; the mixed route closes for new work | player |

## Product story

Not planned yet; it gets its own plan. All `ToDo`.

**Why it is needed.**

- **A demo for buyers.** People judge an animation tool by its own presentation, so the product needs a story about itself that shows what it says.
- **A test of the engine on its hardest case.** The story explains abstract things (a beat, a snapshot), mixes diagrams, free pictures and camera moves, and is told with a voice.
- **A shared vocabulary.** Authors, the team and the models learn project, story, scene, beat, snapshot and the frame areas from one picture-led explanation instead of a glossary.

**What it must show.** How an animated story differs from a static deck:

- elements persist and move instead of cutting from slide to slide;
- the camera goes into detail and back out to the whole;
- motion carries meaning (a step forward, a split, a merge);
- the voice and the pictures keep time;
- the same story can be watched, presented live or skimmed ([Playback modes](#playback-modes)).

[Beyond slides](./beyond-slides-demo.md) is a first, short version of parts 1 and 2.

**Parts.** Each part is a group of scenes with its own words. Each is built twice:

- **the ideal**, by hand, as the reference, like the gold warehouse;
- **a model's draft**, from the same words and the current guide.

The two are compared in the gallery and with the judge. A part is done when the product owner accepts the ideal and the draft comes close enough to show where the guide or the engine falls short.

| Part | Scenes about | Key ideas it shows |
|---|---|---|
| **PS1 Why** | The recurring presentation: the same deck rebuilt every month, slides that cut, a context lost between pages | The problem, from the business user's side (the primary ICP) |
| **PS2 Beyond slides** | One canvas, elements that persist, a camera that zooms in and back | What makes it different from a deck; reuses Beyond slides |
| **PS3 How a story is built** | Project → story → scenes → beats → snapshots (key and interim) → elements; speech segments; transitions | The data model, as pictures that build on each other |
| **PS4 How a picture is built** | Areas with roles, arrangements and diagrams in them, free pictures, moves between pictures | [Frame areas](#frame-areas): the story dogfoods spec v3 |
| **PS5 From script to story** | Words in, a draft out, review notes, a voice, timing that follows the voice | [Script to draft](#from-script-to-draft), [Voice](#voice) |
| **PS6 Ways to show it** | Watch, present live, skim; a closing picture of the whole journey | [Playback modes](#playback-modes); a closing zoom-out over all parts |

Order: PS2 and PS3 first (Beyond slides and the data model exist), PS4 once FA2 has its reference set, PS5 and PS6 last.

## Playback modes

Not planned yet; it gets its own plan. Status `ToDo`. Takes over the delivery modes D1 (presenter) and D1r (review) of the [authoring experience](./authoring-experience.md#delivery-modes).

**User needs.**

- **Review fast.** As an author, I want to watch the animation without listening to the whole speech, so I can check the motion between two key frames, or of the whole project, in seconds. While a line is spoken, several things can move with still moments between them; I want to see the moves and skip the still moments.
- **Present live.** As a presenter, I want to click from one key snapshot to the next while I talk, with or without the recorded voice, so the story works like a slide deck in a meeting.
- **No speech at all.** As an author, I want a story without speech, an "advanced PowerPoint", that moves on by itself after a time that fits what is on screen, or on a click.

**Today.** Step mode (*Play all* off) plays the move into the next key snapshot and stops ([storyline playback](./storyline-playback.md)). With a voice a step stops at the end of its line, which suits a recorded talk but not a presenter who speaks over it. Every beat needs a speech segment; without a voice the hold comes from its words (`estimateSpeechSeconds`), and a silent beat can only be faked with an empty text and a `durationSeconds`. Nothing skips the still moments.

**Proposed solution.** One timeline and one `stateAt(t)`; the modes differ only in how the clock runs and where it stops.

| Mode | Clock | Moves on | Stops at | Sound |
|---|---|---|---|---|
| **Watch** (exists) | voice or estimated | by itself | — | on |
| **Review** | still moments squeezed to about 0.4 s, motion at real speed | by itself | end of the chosen range | off |
| **Present** | real time for moves | a click (keys, clicker) | end of the motion (option: end of the line) | optional |

| Part | What it delivers | Notes |
|---|---|---|
| **PB1 Review** | A story-core function that finds the still intervals (no move, `via` leg, timing window, typing, counting or camera change running) and a time map that squeezes them; the player remaps its clock; a range from key frame A to B on the key-frame rail, or the whole project | No data change. Keeps voice cues: items that arrive on their words still move, only the gaps between them shrink |
| **PB2 Present** | A *stop at* option, end of motion (live default) or end of line (today); sound and captions optional; full-screen stage; presenter notes (D1) | Later: reveal steps as click stops, like PowerPoint builds (reveal interim snapshots and voice cues), as a presenter option, not a change to `Snapshot.kind` |
| **PB3 Without speech** | `Beat.speechSegmentId` optional; `Beat.hold`: seconds or `'click'`; without speech the hold defaults to the reading time of the new words on screen; drafts from a brief or outline instead of a narration | Changes the data model: an amendment to [ADR-002](../../technical-architecture/adr-002-story-engine.md) |

Order: PB1 first (cheap, no data change, useful for gallery reviews now), then PB2, then PB3.

## Text measure, later

Not in the [text measure plan](./plans/text-measure/master-plan.md):

| Item | What | Status |
|---|---|---|
| Server measurer | The `TextMeasurer` in Node on the same `@fontsource` files (fontkit or HarfBuzz as WASM): real sizes in the model's checks, the batch runners and video export; calibrated by the browser's drift check | `ToDo` |
| Other aspect ratios | 9:16, 1:1 and 4:5: a story per ratio drafted by the model, checked per ratio (dropped from TM P9, the product owner, 2026-12-19: only 16:9 is needed for now, and another ratio mostly needs its own animation, generated for that ratio, not a reflow of the 16:9 one; measurements of a rule-based reflow in [P9-reflow.md](./plans/text-measure/P9-reflow.md)). 9:16 is part of [room for a speaker](./speaker-room.md); 1:1 and 4:5 stay open | `InProgress` |
| Font pairs and uploads | A heading font and a body font per project; fonts a user uploads (R2, licence check) | `ToDo` |
| Older verbs on the measurer | `place`, spec v2 and mixed mode measure text with the measurer instead of the estimate; also `groupWidthFor`, `groupCell`, `stopNeed`, `chipWidth`, `entrySize`, map labels and legends (moved out of TM P6, 2026-12-19) | `ToDo` |

## Templates and text, later

Not in the [templates and text plan](./plans/templates-and-text/master-plan.md):

| Item | What | Status |
|---|---|---|
| Centring of frame 1.1 | A row is centred in its visible area, not in the whole frame | `ToDo` |
| Labels that grow with their words | A fourth fit: the box grows to fit its words, and the card grows with it (changes the layout around the card) | `ToDo` |
| Built-in transitions between template copies | When one copy loses a variant and another gains it, the change moves between them instead of fading out and in. Builds on variants. Candidates, to be defined: travelling border, cross-fade, slide of the fill | `ToDo` |
| Template copies as menu items in slide mode | In step mode the engine detects copies whose variant marks the active one across frames and makes them clickable: a click shows the frame where that copy is active. Builds on `MenuChoice` | `ToDo` |
| Variants: more | A block tile names its variants; variants on lines (connectors, paths); editing a frame's variant by hand in the inspector | `ToDo` |
| Per-frame stage colour | A scene or key frame sets its own `background` from the theme's colours (or a gradient of them): words on the stage and the contrast check follow it, and the player blends from one background to the next. For colourful decks (a yellow section slide, then a blue one) | `ToDo` |
| Gradient paper | `look.fill` of a card or panel takes a gradient of theme colours, as drawings already can | `ToDo` |
| Drop `keyVisuals` from the guide | Measure whether the storyboard guide loses anything without it, since building blocks come from code | `ToDo` |

## MCP server, later

Not in the [MCP server plan](./plans/mcp-server/master-plan.md). Product doc: [Animastory MCP server](./mcp-server.md).

| Item | What | Status |
|---|---|---|
| Trial with Claude Code | The tasks of the [trial](./test-plans/mcp-server-trial.md) and the log-in, before the hosted site offers it | `ToDo` |
| A run of our server's model through the tools | Needs an OpenAI account that accepts runs. Never seen on the hosted site either | `ToDo` |
| Voice and recordings | Generated voice and own recordings through the tools, as in [studio voice](./studio-voice.md) | `ToDo` |
| Creating variants | A tool that makes a [variant](./story-variants.md). Today the tools work only on variants that exist | `ToDo` |
| Video export | A video of the story, asked for in the chat. Waits for video export itself (see [Notes on order](#notes-on-order)) | `ToDo` |
| Pictures of key frames in the chat | The person sees the key frames without opening *Review*. Today the answer is words and a link | `ToDo` |
| A picture of the result for the model | The model that drew a version sees it and can correct what the checks do not find | `ToDo` |
| The guide once per conversation | Each request of the harness's own model holds the guide again. Send it only the first time | `ToDo` |
| `answer` as an object | `submit_own_model_answer` also takes the JSON object itself, not only its text | `ToDo` |
| Animated draft from approved key frames | Today a draft is drawn anew from the script. See *Animate approved scenes* in [Storyboard studio, later](#storyboard-studio-later) | `ToDo` |
| CI on a newer Node | CI runs on Node 20. Move it to a newer version | `ToDo` |

## Notes on order

- **Motion before elements:** M1 proves the explainer moves (structure, then focus on a part) with today's elements. M2 then adds the elements those moves need most: cards whose icon or title can leave the card.
- **Storyboard before editor:** M3–M4 run in the lab with JSON underneath, so authoring is tuned before any editor UI is built (M5).
- **Voice before M4 and M5:** voice sync (`VS0` to `VS3`) comes before M4 and M5. The format gains an optional `Project.voice`; stories without it play as before. Text to speech, your own audio and your own video follow it (see [Voice](#voice)).
- **Video export** (Hyperframes) stays parked until the web player flow is proven.
