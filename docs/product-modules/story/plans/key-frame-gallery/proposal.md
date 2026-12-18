# Key-frame gallery and a clearer review area — proposal

Status: ToDo (proposal, waiting for the author's approval, 2026-12-15)

## Why

The author reviews pictures one version at a time, in the pattern gallery. That is slow. Many faults repeat across stories: small labels, empty bands, counts in cards. A page that shows every key picture of every story at once, sorted by what it shows, lets the author mark many pictures in a few minutes. The marked pictures then become examples and rules for the model.

## Pages: one bar for three areas

Today the home page is the player with about 50 demos, and it links to the Script lab and the Pattern gallery. The storyboard contact sheet and the judge's still page can only be reached by URL.

Proposal: one top bar on every page, with three areas.

| Area | Pages | For |
|---|---|---|
| **Watch** | `/` (the player and its demos, as today) | Playing whole stories |
| **Make** | `/lab` (Script lab), `/lab/storyboard` (contact sheet of a test set) | Writing a story, drafting from a script |
| **Review** | `/review/frames` (**new**: key frames), `/review/patterns` (today's pattern gallery), later `/review/moves` | Marking and comparing |

The old addresses redirect, so links already in the docs keep working.

## The key-frame gallery

### What it lists

Every key snapshot of every story we keep:

- the player's demos;
- the pattern-gallery versions;
- the replay specs.

That is several hundred pictures. Test runs are not listed unless one is added by hand.

A frame is shown at its stop time, the same picture the player stops on. It is rendered live, small, and only once it scrolls into view. No PNGs are stored.

A frame's id is its story, its snapshot id and a short hash of its picture. When a story changes, a mark on the old picture shows as *changed since marked* and is not lost.

### Labels (worked out by code, no model)

Every frame carries labels from several families. Each family is a filter. One family, chosen in a menu, groups the page into sections.

| Family | Values | Worked out from |
|---|---|---|
| **Arrangement** (default grouping) | one thing · pair · row · column · grid · hub (one in the middle, others around) · flow (connected by arrows) · stack/layers · chart · map · scene (a drawing that fills the frame) · free | The boxes of the lead elements, the strokes between them, the kinds |
| **Count** | 1, 2, 3, 4, 5, 6, 7+ lead elements | Lead elements: those not behind others, not a title, not a part of a card. A card with its items counts as one |
| **Element types** | card · number · icon with label · list · chart/bars · drawing · map · photo · text only | Content kinds of the lead elements; several per frame |
| **Move in** | first picture · zoom in · zoom out/back · grows (things added) · explain/decompose · replace · camera travel | The verb of the script step that made it, where there is one; otherwise how it differs from the picture before (camera, carried, new, gone) |
| **Role** | opening · overview · detail · closing | Place in the story, and the camera compared with the pictures before and after |
| **Section** | the six sections of the player (Patterns · Combined patterns · Maps · Storyboards from speech · Storyboards from scene descriptions · Static-slide presets) | From the player's list (`story-sections.ts`) for demos and v2; for a gallery version, its pattern's section, or *Static-slide presets* when it is built from layout presets |
| **Group** | the group inside the section | The player's group, or the gallery group with *(gallery)* |
| **Origin** | demo · by hand · spec by model · free by model (with the model's name) | From where the story comes from |
| **Your mark** | best · good · fix · bad · unmarked · changed since marked | From the marks |

Each frame links to:

- its story, which opens the player at that stop;
- its use case or pattern, where there is one.

### Marking fast

- Nothing is drawn under the frames.
- A marked frame has a small coloured dot in its corner.
- **Two clicks:** click a frame to select it. A small bar appears with **Best · Good · Fix · Bad** and an optional note. Clicking a mark saves it and moves to the next frame.
- **Keys:** the arrow keys move between frames, keys 1–4 mark, N opens a note, Enter opens the larger view (the same popup as in the pattern gallery).
- *Unmarked only* hides what is already marked.
- *Best stories only* is on when the page opens: only the stories marked best in the pattern gallery (`gallery/marks.json`) show, and every count and filter counts those. Turn it off to see every story. *Clear* leaves it as it is.
- Marks are saved in `apps/story/gallery/frame-marks.json`, like `marks.json`.

### What the marks are used for

1. **Examples for the model.** The best frames of an arrangement, as short descriptions or their JSON, go into the guide as references. The bad ones, with notes, become rules.
2. **Measuring.** The share of each mark per origin and per arrangement shows where the drafts are weak.
3. **Calibrating the judge.** The judge's score is compared with the author's marks over hundreds of frames, not 29 versions.

## Later: moves between frames

The same page for **pairs** of consecutive key frames, playing the move between them. Labels:

- from-arrangement → to-arrangement;
- the kind of move: carry, grow, zoom in, back, replace, stagger.

They are marked the same way. Moves marked best become **recommended defaults**, for example *row → one of the row: zoom into it, the others fade*. They are offered to the compiler and the model, never forced.

## Phases

| Phase | What | Done when |
|---|---|---|
| KF1 | `frameLabels`: labels of a key snapshot, in story-core, with tests on demos whose labels are known | Labels for every demo frame; a test per family |
| KF2 | The list of frames from all sources, and the page with live stills, filters and grouping | All frames on one page, about 2 s to the first screen |
| KF3 | Marking: select, the 1–4 keys, notes, `frame-marks.json`, *changed since marked* | Marking 50 frames takes under 3 minutes |
| KF4 | The top bar and the Watch / Make / Review areas; redirects | Every page reachable from the bar |
| KF5 | Moves between frames: pairs, labels, marks, recommended defaults | Later, after the author has marked frames |

KF1 can be handed to a Sonnet sub-agent with a precise brief (pure functions and tests), under the sub-agent rules of `../pattern-gallery/master-plan.md`. KF2 and KF3 run in the main session.
