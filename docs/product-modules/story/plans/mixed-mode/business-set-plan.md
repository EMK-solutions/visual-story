# Business set, a panel instead of the card, and key frames first

Status: `InProgress` (BZ.1 to BZ.3 done, BZ.4 round 1 done). Date 2026-12-16. Follows round 2 of L0 (`minimal-guide-proposal.md`).

Three parts:
1. **A business set of use cases**: 10 recurring presentations and 5 process flows, a gallery group of their own that can be run as a set or a sub-set.
2. **The card**: what to replace it with, so that the model is not pushed into one or two card shapes.
3. **Key frames first, then animation**, with a first pass for visual assets and variants: the approach, not to build yet.

## 1. The business set

A new gallery group **Business** (`apps/story/gallery/business/`, ids `GAL-BIZ-01` to `15`), written as a presenter would say it, each with an *expected style*. `mixed-run --group business` runs one; a list file (`scripts/briefs/business.json`) names sub-sets: `recurring` (01–10), `flows` (11–15), `history` (the ones that turn from now to the past: 01, 02, 03, 06, 08, 09, 10).

What the set tests, beyond round 2:
- **Progressive exposure:** a picture that fills in as it is spoken (a grid of figures, a list of risks), the `build` helper.
- **Now, then the past:** the current week, month or quarter first, then a turn to the last *X* weeks or months (a trend, a row of periods), with what stays (the current figure) moving into its place in the history.
- **Mostly static "slides"** that hold for several segments, next to real movement.
- **Real figures,** all said in the words, so that accuracy can be checked.

### Recurring presentations (01–10)

| # | Title | What is said (in short) | Tests | Expected style |
|---|---|---|---|---|
| 01 | Monthly support review | November: 4,180 tickets (+6 %), first reply 2.1 h (from 3.4), satisfaction 4.5 of 5; then the last six months: tickets flat, reply time falling since the new triage in August; one problem: billing questions doubled | Grid of four figures built up, then the reply time becomes a six-month line | Dashboard, figures in a grid, one colour for better and one for worse |
| 02 | Quarterly sales review | Q3 bookings 2.4 M against a target of 2.2 M; Europe ahead, North America behind; then the last eight quarters with Q3 the best since 2024; two large deals moved to Q4 | One headline figure, a split by region, then eight quarters with this one lit | Sales review: bars and figures, target as a line |
| 03 | Weekly warehouse status | Week 48: 9,600 orders shipped, 97 % on time; Tuesday the conveyor stopped for three hours; the last twelve weeks: on time above 95 % except the peak week | This week's figures, one event marked on a day, then twelve weeks with the dip explained | Operations board: simple, factual, a timeline of days |
| 04 | Project status: ERP migration | Four workstreams: finance green, purchasing green, warehouse amber (interfaces late), reporting red (no data owner); go-live still 1 March if reporting gets an owner by Friday; burn-up: 62 % of tasks done after ten of sixteen weeks | Status per workstream built up, then the burn-up against the plan, then the one decision | Project report: status colours with a meaning, a timeline |
| 05 | Product roadmap update | Now: export to PDF and SSO, both shipping in December; Next: offline mode and a mobile view; Later: an API for partners; since last quarter, mobile moved up, the partner API moved down | Three columns, then items move between them to show what changed | Roadmap board: columns and items, movement shows change |
| 06 | Monthly marketing funnel | October: 52,000 visitors, 2,100 leads, 380 trials, 61 new customers; trial to customer rose from 12 to 16 %; the last six months of that rate | A funnel filled step by step, then one rate becomes a six-month trend | Marketing review: a funnel, one highlighted rate |
| 07 | Year in review | 2026: revenue 18 M (+22 %), customers from 410 to 560, team from 64 to 81; the four quarters each with one highlight: a new office, the mobile app, the largest customer, ISO certification | A few big figures, then a year as four quarters, one highlight each | Annual review: calm, large figures, a year as a line |
| 08 | Budget against actual | November spend 1.31 M against a budget of 1.25 M; marketing over by 80 k (an event paid early), IT under by 25 k; year to date 0.5 % under budget | Departments as pairs of bars, one over marked, then the year so far as a running line | Finance: bars of budget and actual, over and under in two colours |
| 09 | Sprint review | Sprint 24: 34 of 40 points done; the new search and the invoice fix shipped; two stories carried over; the last six sprints: velocity between 30 and 36, steady | Done against committed, shipped items, then six sprints as bars with this one lit | Engineering review: plain bars and a list |
| 10 | Customer review for a client | Acme used the product on 4,200 projects this quarter, 30 % more; three of five teams use it every day, two not yet; over four quarters, use grew every quarter; next: training for the two teams | Usage figure, adoption by team as five units, four quarters, then next steps | Customer QBR: friendly but business, the client's teams as units |

### Process flows (11–15)

| # | Title | What is said (in short) | Tests | Reuses |
|---|---|---|---|---|
| 11 | How we hire | Five steps from the manager's note to the offer, about four weeks | Steps on a line, one by one, the time span at the end | `use-cases-l0/new-hiring-steps` (same words) |
| 12 | A new customer's first two weeks | Contract signed, kickoff call, data import, training, first report; who does what | Steps with owners, the handover between teams | `c03` Onboarding, new words |
| 13 | From order to cash | Order, credit check, picking, shipping, invoice, payment after 30 days; where it waits longest (the credit check, two days) | A flow with one slow step marked | New |
| 14 | When a system goes down | Alert, on-call engineer, status page, fix, review within five days; the last incident took 42 minutes | A flow with a loop back (the review changes the alerts) | New |
| 15 | Approving a purchase | Under 5,000 the team lead approves; up to 50,000 the department head; above that the CFO; most requests are under 5,000 and take one day | A branching flow by amount, one branch carrying most | New |

Run the set in two rounds of at most 8, as before: first 01, 03, 04, 05, 11, 13 (one of each kind), then the rest once the guide is adjusted. Score with the judge (six criteria) and compare sub-sets.

## 2. The card: a panel the model fills, with optional presets

**What is wrong today.** A card is a fixed layout: one icon, one title, one second line, placed by code. The model uses it when the thing looks like an item (plans, people), and then every such picture looks the same (Pricing plans, Org chart round 2). A pricing plan needs a price, three features and a badge; a person needs a name, a role and maybe a figure. The card cannot hold them, so the model either draws everything (round 1) or settles for the card (round 2).

**Recommendation: replace the card in the guide by a panel, keep the card shapes as presets.**

- **Panel** (`content.kind: "panel"`): a piece of paper and nothing else: surface (`raised`, `flat`, `outline`, `glow`, `none`), tone, corner radius, optional header band. The model puts **any elements inside it**: texts, numbers, icons, chips, lines, drawings, even other panels. The engine already has nested elements (`parentId`, boxes as fractions of the parent, opacity and moves following the parent): a panel is that, with a look.
- **Inside a panel the model places children** either with their own boxes (in the panel's units, 0 to 1 or in pixels of the panel) or with `arrange` inside the panel (`"area": "inside"` with padding), so a column of three features is one line.
- **Presets** are named fillings of a panel that code expands: `item` (icon, title, caption: today's card), `stat` (figure and label), `person` (symbol, name, role), `plan` (name, price, features, badge), `status` (title, colour, one line). The guide lists them **by name with one line each**; the model uses one only if it fits, and may still add its own children to a preset panel. A preset is a shortcut, not a shape the story has to fit.
- **The panel moves as one:** build-up, `arrange` and moves treat it as one element, its children follow. A child can still be addressed on its own (lit, counted, replaced) as today.

What this needs in the engine: a `panel` kind (surface without content, children laid out by their own boxes), `arrange` inside a parent, the presets as expansions (like `expandCards` today), and the design checks applied to children as seen (already done for cards). About one phase of work.

**Presets the model looks up by a tool call.** It suits the direction but not yet the way we call the model: today a story is one JSON answer, without tools. When the agent works in turns (it will for revise-by-notes and key frames first, section 3), add `list_presets` (names and one line) and `describe_preset(name)` (fields, an example, what it cannot do), and keep only the names in the guide. Until then, the names and one line each cost about 300 characters: cheap enough to list.

**Why not simply remove the card.** Without presets the model draws a pricing plan from scratch every time; that cost round 1 its business look. With a panel it can build exactly the plan it needs from blocks, and a preset saves it the work when the plan is an ordinary one.

## 3. Key frames first, then animation: with assets and variants

The idea (advice only, not to build now): a first pass that the author approves before any motion is made, perhaps with several variants to choose a direction.

**Recommended approach: three passes, each approved before the next.**

1. **Direction (look board).** For the whole story, the model proposes **two or three visual directions**. Each direction is small: a palette, the visual vocabulary (which blocks, which drawn assets, how people and numbers look), and **one hero key frame**: the picture that carries the story's main idea. The author picks one, or mixes ("direction A, but the icons of B"), with a short note.
2. **Assets and key frames.** For the chosen direction, the model writes the **asset sheet**: every drawing, own icon and preset panel the story will use, each with an id and its role ("the warehouse", "a parcel", "the price tag"), and then **all key frames** built only from those assets and blocks, each with a **motion hint** in plain words ("the parcel travels from the warehouse to the house; the figure counts up"). The author approves or marks frames, the same way as on the key-frame page today.
3. **Animation.** A second call gets the approved asset sheet and key frames as fixed input and only adds interim pictures, moves, timing, build-ups and the camera. It may not change a key frame. The engine can make default motion where the hint is plain (what stays moves, what is new comes in), so this pass can be small.

**Why assets in the first pass help.**
- **Consistency:** a drawing made once and reused keeps its look in every frame; today each picture can redraw "the warehouse" slightly differently.
- **Cheap variants:** a direction with one hero frame costs about a fifth of a full draft, so three directions cost less than one more draft round, and the author steers before the expensive work.
- **Reuse beyond one story:** an approved asset sheet can become a company's library (its products, offices, people symbols), handed to every later story: a step towards brand styles.

**Does the model lose context?** Not if each pass gets what the last one fixed: the words, the chosen direction with the author's note, the asset sheet and the key frames as JSON. The risk is the opposite: a pass that may only *add* may want to change something, so the animation pass must be told that key frames are fixed and its faults checked against them (same ids, same boxes in key pictures).

**What it costs.** Three calls instead of one, and the author's attention twice. For a quick draft the one-pass mode stays: **support both**, one pass (today) and *direction → key frames → animation* when the author wants to steer.

**Alternatives worth keeping in mind.**
- **Rough animation first:** code animates the approved key frames with default moves, the author reviews that as a draft, and only frames that need special motion go back to the model.
- **Scene by scene:** approve and animate one scene at a time; good for long stories, worse for consistency across scenes (the asset sheet fixes that).
- **Revise by notes on a full draft** (today's revise): cheapest when the first draft is close; weakest when the direction itself is wrong.

## Steps

| Step | What | Status |
|---|---|---|
| BZ.1 | The author agrees on the 15 use cases (titles, figures, styles) | Done |
| BZ.2 | Words and patterns for the 15 in `gallery/business/`, sub-set list file | Done |
| BZ.3 | Panel with children, `arrange` inside a parent, presets as expansions; guide changed; tests | Done |
| BZ.4 | First round on 6 of the set, judged; second round on the rest | InProgress |
| BZ.5 | Key frames first: a plan of its own, after BZ.4. Planned as the [storyboard studio](../storyboard-studio/master-plan.md) (ADR-010) | InProgress |

## What was built (BZ.2, BZ.3)

- **The set:** `apps/story/gallery/business/` (group *Business*, `GAL-BIZ-01` to `15`), each with `words.narration.md` and `pattern.json` with its `style`. 11 has the words of *How we hire* (`use-cases-l0`), 12 is the onboarding use case (`c03`) in new words. A pattern may have no version yet (the gallery says so). Sub-sets in `apps/story/scripts/briefs/business.json` (`round-1`, `recurring`, `flows`, `history`); `mixed-run --group business --set <name>` runs one in turn.
- **The panel:** `apps/story/src/lib/server/free-panel.ts` expands `{ kind: "panel" }` before cards: light paper becomes a `plate` (which may now hold children, `kinds.ts`), dark or no paper a `group`. Children have boxes in the panel's units or are placed by the panel's own `arrange`; they are kept as fractions of the panel, so they go wherever it goes, in every picture, keeping the opacity, value or draw a snapshot gives them. Words on light paper are dark; a number on a panel has no paper of its own. Presets `item`, `stat`, `person`, `plan`, `status` write children named `<panel>--<part>`. An arranged panel keeps its own proportions.
- **The guide** (`mixed/l0-guide.md`, now `mixed/l0/core.md` with parts; the default composed guide copied to `prompts/mixed-l0.md`): the Card row is replaced by the Panel row and a section *Panels* (paper, children, arrange inside, presets by name with one line each, panels in panels).
- **Fixes:** a number without paper on the dark stage or a dark panel takes the stage's ink (it was dark on dark: the low-contrast labels of *Support week*); a plain icon on a panel (a tick, a bullet) is not flagged as a too-small picture.

## Round 1 (BZ.4), 2026-12-16

Six stories, GPT-6.2 Sol, variant `l0`: all passed the checks (three on the first or second try, the roadmap on the third), $0.87 for drafts, $0.26 for the judge.

| Story | Meaning | Clarity | Style | Layout | Flow | Accuracy | Panels / presets |
|---|---|---|---|---|---|---|---|
| 01 Monthly support review | 4 | 3 | 3 | 3 | 4 | 3 | 5 / none |
| 03 Weekly warehouse status | 4 | 4 | 5 | 4 | 4 | 3 | 4 / 2 `stat` |
| 04 Project status: ERP | 3 | 4 | 5 | 4 | 4 | 3 | 6 / none |
| 05 Roadmap update | 4 | 4 | 5 | 3 | 4 | 4 | 7 / none |
| 11 How we hire | 3 | 4 | 5 | 4 | 4 | 5 | 5 / none |
| 13 From order to cash | 4 | 4 | 4 | 3 | 4 | 5 | 5 / none |

What it shows:

- **The panel is used everywhere, and freely:** every story uses panels, filled with the model's own icons, texts, chips, numbers and drawings (a roadmap board of three columns, a status grid, a dashboard). Presets were chosen only twice: the model builds its own children when the preset does not fit, which is what was asked.
- **Style is steady:** 5 in four stories; the business look holds. No score below 3, but none is judged *good* yet.
- **The new weak spot is accuracy of trends (3 in three stories):** charts draw a point for every month or week although the words give only the start, the end or a direction. Next fix for the guide: draw only the figures the words give; a direction without figures is a labelled arrow or a band, not made-up points.
- Smaller: the support review used purple beside its two meaning colours; an opening dashboard held four empty panels for a while; callouts stood far from the tiles they explain.


## After round 1 (2026-12-16): inspector, fixes, a modular guide, a planning board

- **Inspector of a key frame** (player and gallery *Play*): *Frame layout* (a built-in layout, or `arrange` groups and own boxes by band: title band, body, footer; then each panel with its paper, preset and inner layout, nested panels indented) and *Motion into this frame* (the move: seconds, ease, path, interim pictures, staggered elements; a `build`; the camera; what enters, leaves, moves, grows or shrinks, counts, is drawn, typed or counts up). `lib/frame-layout.ts`, `lib/frame-motion.ts`. *As written* now also lists the elements a frame places by `arrange` or brings in by `build`.
- **Engine fixes:** a panel with `paper: none` drew a box anyway (the bare `group` still got a group's tint and edge, with square corners: the boxes under the icons of *Order to cash*); now it draws nothing. A chip of a free scene follows its box (`sizedBy: box`): with a fixed size its icon was tiny (*ERP status*). The shape fault now names panels and says why (what lies on a panel would be stretched).
- **The guide in parts:** `apps/story/mixed/l0/core.md` never changes and has slots filled from `parts/`: `style/business`, `pace/calm` (default), `pace/lively`, `pace/by-content`, `colours/default`, plus the author's own notes (section *From the author*, from the request's `guide.author`). `mixed-agent` takes `guide: { style, pace, colours, author }`; `mixed-run --pace <name>` names the version after it (`l0-by-content`). The default composed guide is in `prompts/mixed-l0.md`. One new line in the core: `arrange` places for one snapshot only and fixes nothing.
- **GAL-BIZ-16, monthly review and planning board** (Kanban: October planned against done, the portal that opens into four parts of which two carry over, November planned, dark mode dropped). Two versions:

| Version | Meaning | Clarity | Style | Layout | Flow | Accuracy | Moves | Resizes | Camera moves | Cost |
|---|---|---|---|---|---|---|---|---|---|---|
| `l0` (pace calm) | 4 | 4 | 5 | 3 | 3 | 5 | 5 | 0 | 0 | $0.20 |
| `l0-by-content` | 4 | 4 | 4 | 3 | 3 | 4 | 18 | 4 | 3 | $0.36 (+ $0.47 for a first run that kept 3 faults) |

  Moves, resizes and camera moves are counted between neighbouring key frames. The pace part works: the same words give more than three times as much motion, at about the same scores. Both still miss the drop of dark mode as a visible exit, and neither follows the carried-over parts from October into November.

## Figure, no chip, scenes from the author, by-content pace (2026-12-16)

- **Figure instead of Number:** the guide's block is `{ "kind": "figure", … }` (the engine's `stat`, sized by its box); the panel preset is `figure` (`stat` still read). A figure counts to its `value` while its line is spoken from 0, or from `countFrom`: above the value it counts down (`ElementState.countFrom`, `StatFace`).
- **No chip in the guide:** the block is gone; presets `status` and `plan` still draw their pill inside. A line on trends: a chart shows only the values the words give.
- **Scenes from the author** (`script-to-draft.md`, *Scenes the author describes*): `# title` and `> what it shows` lines in the script, never spoken. The lab's *Draft animation* sends them to the model; `mixed-agent` takes `scenes` and faults an answer with other scenes; a gallery use case gives them in `words.scenes.md`. BIZ-16 has two scenes (October, November), because a scene starts fresh and the board must stay on screen within one.
- **Re-run at pace `by-content`** (all ok on attempt 3, $0.87 drafts, $0.15 judge):

| Story | Pace | Meaning | Clarity | Style | Layout | Flow | Accuracy | Moves | Resizes | Camera moves | Key frames |
|---|---|---|---|---|---|---|---|---|---|---|---|
| BIZ-16 board | calm | 4 | 4 | 5 | 3 | 3 | 5 | 5 | 0 | 0 | 11 |
| BIZ-16 board | by-content | 4 | 4 | 4 | 3 | 3 | 4 | 18 | 4 | 3 | 11 |
| BIZ-16 board | by-content, scenes | 4 | 4 | 4 | 3 | 3 | 3 | 10 | 0 | 1 | 10 |
| BIZ-01 support review | calm | 4 | 3 | 3 | 3 | 4 | 3 | 0 | 0 | 0 | 7 |
| BIZ-01 support review | by-content | 3 | 3 | 4 | 4 | 4 | 3 | 0 | 0 | 2 | 7 |
| BIZ-04 ERP status | calm | 3 | 4 | 5 | 4 | 4 | 3 | 0 | 0 | 2 | 7 |
| BIZ-04 ERP status | by-content | 3 | 4 | 5 | 4 | 3 | 5 | 0 | 0 | 2 | 3 |

  The pace chose as it should: the two dashboards stayed calm (figures and status), the board moved. With the author's scenes the board follows them: the portal opens into its four parts, and in November its done half stays under October while its open half sits In progress, so it spans both months. The judge still finds dark mode left in November's Planned column until it leaves, and the month change mostly a relabelled board. Flow stays at 3 to 4 everywhere: pictures that replace the one before are still the main weakness.


## Growing boxes demos and next proposals (2026-12-16)

- **Demos in the player** (section *Growing boxes*): five common forms written by hand as free-scene answers with the L0 blocks only (`apps/story/src/lib/server/box-demos.ts`, assembled by `scripts/box-demos.ts`): a fixed container that fills one by one (12 seats, a figure that counts the booked ones), a container that grows as it fills (the Done column), one box that opens into its parts while the others make room and closes again, items that move between containers (a Kanban week), and a share that fills (7 of 10, the only chart, because it is a grid). The checks warn on two of them: short Kanban columns leave the bottom empty, and tiles that pass each other count as crossings. Both are meant; the motion check may be too strict for tiles moving between columns.
- **What writing them showed:** the boxes are easy with `arrange`; the work is in the moves. *One box opens* took about 40 lines of boxes and per-element timing to keep the tiles from crossing; a helper would make it one line.
- **Proposals** (not built):
  - *Looks of a panel:* open, bounded fields instead of a closed set: `corners` (0 to 48 units), `shadow` (`none`, `soft`, `strong`), `border` (width 0 to 12, tone), `fill` (tone and opacity). The closed set was a leftover of the cards, not a decision.
  - *Icon and label panel:* the `item` preset with `labelSide` (top, right, bottom, left), an optional sub-label, icon share of the box and icon shape. Code sets font sizes, gaps and alignment from the panel's box, so tiles of one `arrange` are identical.
  - *Templates:* the model defines a panel once with slots (`{{title}}`, `{{icon}}`, `{{tone}}`, `{{value}}`) and makes elements from it with their own values. Presets are templates the engine ships; this lets the model make its own. Variants fill slots only; another structure is another template.
  - *Fit to children:* `fit: "children"` with `grow: "down" | "right"`; one `arrange` group gets the size of its largest member (`same: true`, the default), so columns side by side stay level unless the model says otherwise.
  - *Move helpers* (the old verbs as snapshot fields, like `arrange`): `open` (one element opens into its parts, the others to a rail), `fill` (a grid fills by a count, staggered), `move` (staggered moves between containers on an arc). Each writes an ordinary snapshot and timing the model can see; what the model writes itself wins.

## Move helpers, templates, looks, the icon-and-label item (2026-12-16)

Built from the proposals above; all in the L0 guide (`apps/story/mixed/l0/core.md`), each with what it fixes and when to build your own instead.

- **Move helpers** (`apps/story/src/lib/server/free-moves.ts`), fields of a snapshot like `arrange`; code writes the boxes and the timing of the move into that snapshot, and what the model writes itself wins:
  - `fill`: a fixed container whose square slots fill in reading order up to `count`; placeholders drawn by code or none (`placeholders: false`); items the size of their slot (`inset: 0`) or a box inside it (`inset` > 0); the new ones come in one after another (`grow` or `fade`). The container is an `area` or `"in": <id>` with a `padding`.
  - `open`: one element goes to the top of the view, its parts in a row under it with lines from it, the others to a dimmed rail (`left`, `right`, `top`, `bottom`) or away (`hide`); the opened one moves first, then the others, then the parts.
  - `move`: what changes place moves first, one by one, on an arc; what makes room follows.
  - Moves a helper timed are not checked for crossings (`freeFaults`, `choreographed`): the model cannot change them.
- **Templates** (`free-templates.ts`): `"templates"` beside the scenes or in a scene, slots `{{name}}`, elements `{ "id", "use", "with" }`; ids inside a copy are prefixed with its id; copies may sit in panels.
- **Looks** (`ElementLook`): `corners`, `shadow` (`none`, `soft`, `strong`), `border` (width and tone), `fill` (tone and strength) on panels, figures and shapes (`components/paper-look.ts`); a panel without paper may still have an edge or a fill. One typeface: the model cannot change it.
- **`item` preset:** `labelSide` (right, left, top, bottom), a sub-label (`caption`), `iconSize`, `iconShape`; code sets sizes, gaps and alignment from the panel.
- **Overlap check:** an element wholly on a group at least three times its size lies in its container and is not an overlap (`pictureIssues`).
- **Demos** in the player's *Growing boxes* use them: fill with slots and a box inside each, fill without placeholders in a frame with an edge, `open`, a Kanban board of `task` copies with `move`.

**Run on ten business stories** (set `helpers` in `scripts/briefs/business.json`, `mixed-run --set helpers --pace by-content --tag helpers`, no judge; $1.87). Seven ended without faults and are in the gallery as `l0-by-content-helpers`; the planning board (two scenes), the roadmap and the funnel kept faults that have nothing to do with the new parts (text cut off, too many words at once, a panel that changes shape).

| Story | Answers | Templates (copies) | Looks | `fill` / `open` / `move` | `item` |
|---|---|---|---|---|---|
| Monthly planning board, scenes | 3, faults | 3 (33) | corners, shadow | – | – |
| Sprint review | 1 | 3 (8) | border, fill | – | yes, in a template |
| Roadmap update | 3, faults | 2 (10) | corners, border, fill | – (wrote its own staggered timing) | – |
| Weekly warehouse status | 3 | 3 (6) | – | – | – |
| Order to cash | 2 | 2 (7) | corners, shadow | – | yes, in a template |
| Hiring steps | 1 | 2 (9) | corners, shadow, border, fill | – | – |
| Incident handling | 2 | 1 (5) | corners, shadow | – | – |
| Marketing funnel | 3, faults | 3 (12) | – | – | – |
| Customer quarterly review | 3 | 1 (7) | corners, shadow | – | – |
| Project status ERP | 1 | 1 (4) | corners, shadow, border | – | – |

Templates were taken up at once, in every story (from 4 to 33 copies). The `item` preset was used twice, inside a template (the first count missed presets and looks written in templates; the table is corrected). Looks were used in eight. The three move helpers were used in none: the model wrote its own boxes and timings, also where `move` fits (the roadmap's items moving from Later to Next). Possible reasons: the guide asks the model to doubt them, and these words seldom describe a container that fills. A test with words made for them (seats filling, one step opening into its parts) would tell whether they are understood.

## Words made for the helpers, and the model asked why (2026-12-16)

Three new business stories, written so that one helper fits each (set `helper-words`): **training seats** (GAL-BIZ-17, twenty seats that fill week by week: `fill`), **release stages** (GAL-BIZ-18, the build stage opens into three parts and closes: `open`), **support board** (GAL-BIZ-19, tickets move between Waiting, In progress and Done: `move`). After its last answer, in the same chat, the model was asked which helpers, presets and looks it used and why not the others (`mixed-run --ask-helpers`; `--ask-helpers --about <run file>` asks about an earlier run without writing a story; the route takes `ask`). $0.44 for the three stories, about $0.19 for seven questions.

| Story | Helper it was written for | Used? | The model's reason |
|---|---|---|---|
| Training seats | `fill` | yes: 20 slots from a template, filled 8, then 7, then the trainer's seat | – |
| Release stages | `open` | no | its fixed layout moves the opened stage to the top and the others to a rail or away; the model wanted all four stages to stay in their row, the parts branching below Build |
| Support board | `move` | no | it wanted its own order and overlap: both password tickets finish before the invoice ticket starts, the Friday moves overlap |

Asked about four earlier runs, the model gave the same kind of reasons: `fill` is a grid of equal square slots in reading order (did not fit wide cards or columns); `open` rearranges everything else; `move` puts what changes place first and one at a time, while it wanted another order; the `item` preset was skipped where it wanted a highlight behind the icon or fixed proportions across stages and parts. No reply said the guide was unclear, and no reply said it missed a helper.

**What it says.** The model reads the helpers and weighs them; `fill` is taken where the words call for it. `open` and `move` are refused for what they fix, not because they are unknown. Possible changes, not made: `open` with `others: "stay"` (the others keep their places, the parts come below or beside the opened element); `move` with an explicit order of groups (`order: [["a","b"],["c"]]`, a group moves together, the next waits for it) and `overlap`; `fill` with slots of the item's shape (not only squares) and a column-first order.

**Seen in passing.** Two first answers wrote `via` as a list of strings, the shape of the storyboard spec, where a free scene wants objects; the retry fixed it.

## The rule "too many new words at once" (2026-12-16)

`design-faults.ts`, `wordFaults`: a picture fails when more than **14** words (`DESIGN_LIMITS.newWords`) appear on elements that were not on the picture before. It counts the words of texts, chips, a stat's label, a shape's label and a drawing's texts; numbers that stand alone count as words. The guide tells the model "at most about 12 new words per picture".

It fired on 12 pictures in 10 of 122 attempts of 76 mixed runs, from 15 to 28 words. The largest is the planning board's first picture, "The starting position", 28 words at once: the three column headers (*Planned*, *In progress*, *Done*), the month (*October*), *5 done*, *November 5 planned*, *Not started*, and eight task labels (*Invoice layout*, *Reminder emails*, *Excel export*, *Login fix*, *Price page*, *Customer portal*, *Dark mode*, *Partner reports*). There it is right: a board appears whole while one line is spoken.

**Two flaws, fixed.** (1) The rule compared key pictures only, so a picture whose lines arrive one by one in the steps of a `build` (an interim picture per step) was counted as if all came at once: four lines of five words, built one per segment, failed with "20 new words". It now counts against the picture just before, interim steps included. (2) A text that a new scene brings back with a new id (the same board, rebuilt) counted as new; words that were on the picture before are no longer counted. Not changed: the limit itself (14) and the counting of short labels. A board of eight two-word tasks is read at a glance, unlike 16 words of a sentence; a softer limit for short labels (e.g. counting each label of one or two words as one) would be the next step, if the author agrees.

**Removed, the same day (the author's decision).** There is no rule on the number of words in a picture: a picture may flash a page of small text that is not meant to be read, and a loaded picture may stay long enough to be read. The check is gone from `design-faults.ts`, and the guides (`mixed/l0/core.md`, `gallery/free-scene-guide.md`, the prompts in `prompts/`) now say: as many words as the picture needs; words meant to be read are few, come in with their line, or stay long enough. A picture is held back only for what cannot be drawn well (text cut off, text too small to read, things off the frame).

## A stat cut at the sides (BIZ-17, frame 1.4), 2026-12-16

A stat that follows its box (`sizedBy: "box"`) took its type from the height of the box only, and drew its label on one line. In a tall, narrow box (570 × 420, "+7 / Week two sign-ups") the label came out 584 px wide in a box with 467 px inside its margins, and the box cut it at both sides. Now `statFit` (story-core `verbs/stat-size.ts`) fits the box both ways: the scale is the smaller of height and width, and a label goes on two lines when that lets it be larger by more than 8%. `StatFace` draws with it; the boxes the model set are unchanged. Test: `stat-fit.test.ts`.

## Fill of any shape, the verbs in the player, words (2026-12-17)

- **`fill`** takes `aspect` (width ÷ height of a slot: 1 square by default, 3 a wide card, `"cell"` the whole cell) and `order` (`rows`, the default, or `columns`: each column from the top, also when the last one is short). In the guide's table and its `fill` bullet.
- **Motion verbs in the player:** a section with one demo per verb of the story script, in groups *Build up*, *Change the picture*, *Camera*, *Maps* and *Free scenes: fill, open, move*. Most are scripts of the Script lab; `boxes` and `regroup` had none and got `scripts/verb-boxes.script.json` and `verb-regroup.script.json`. A test keeps every verb shown. A demo listed twice keeps its first group in the key-frame gallery.
- **Words in the guides:** "Don't overload a picture with text, unless the picture needs it: words meant to be read while the voice speaks are few, come in one by one with their line, or stay long enough to be read." No count.
- **Proposed, not done:** rename the free-scene helpers to what they fix (`move` → `stagger`, `open` → `open-out` with options for where the opened element and the others go and whether lines are drawn); words of the speech on labels as an author part of the guide (`{{AUTHOR}}`), not the core.

## `move` is now `stagger`, on the transition, with groups (2026-12-17)

`move` was too broad a name for what it did: time one move. It is now `stagger`, a field of the **transition** (the move between two pictures), not of the picture: `true`, or `{ "groups": ["label", ["a", "b"], "c"], "overlap": 0.3, "path": "arc" | "straight" }`. A group is an id or a list of ids that move together, whatever they do (move, come, leave); groups go in their order, each with a window of the same length; `overlap` 0 makes a group wait for the one before. With groups, everything else that moves makes room from the middle of the move; without them, what changes column or row goes one by one from the left. `path` is the transition's own unless given. A snapshot that still says `move` gets a fault that says where it went. The Kanban demo uses groups (two tasks together; Login done before Export starts), the Open demo `stagger: true`. Tests in `free-moves.test.ts`.

**`open` (a breakdown), explained, not changed.** Its parts are hidden in the picture before and shown in its own; it makes one picture with one order of the move; the others go to one strip or away; a second element opening elsewhere, others that stay where they are (dimmed or not), parts around in a ring (with its own arrows and circle) are all missing. That is a large preset. Proposal: take `open` out of the guide and the code, put a *breakdown* family on the roadmap, and keep what is common in smaller pieces: `arrange` places the parts, `stagger` times the move, a `dim` on a picture's others.

## `open` taken out (2026-12-17)

The `open` helper is gone from the guide and the code: no model used it, and its one form (the opened one at the top, the parts in a row, the others in a strip) fitted few pictures. A snapshot that still names `open` gets a fault that says to place the parts with `arrange` and time the move with `stagger`. The guide now describes the most common form to write by hand: the element grows in place into a box (a panel without paper, with a `look`) that holds its parts; the others shrink, dim and stay in the row; a `stagger` brings the box first, the parts after it, and on closing the parts leave first. The player's *One box opens* demo is built that way. A *Breakdown* family, with its options, is on the [roadmap](../../roadmap.md#free-scene-helpers-later).
