# P7 — Live text edits

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

P4 to P6 lay a story with areas out in the browser with the real font: the player's *Frame areas* stories and the gallery's v3 versions (*Play*) are assembled again from their spec v3 answer (`useMeasuredProject`), the switch *Layout: Stored | Measured here* picks what is drawn, the inspector checks the drawn texts against their boxes, and P6 gave bodies their wrapped height and titles and labels their shrink, floor and cut (answer A, "key frames decide"). P7 lets an author **change a text and see the picture reflow at once**, without a round trip. After P7:

- the player's inspector (*How this frame was made*) has a part **Texts**: every word of the current key frame that the engine measures, at its place in the spec v3 answer, as an input (P7.4);
- an edit is applied to the answer in the browser 200 ms after the last keystroke (or at once on Enter and on leaving the field), the answer is assembled again with the browser measurer, and the stage, the rail and the inspector draw the new layout; the layout's checks (P6's faults) and the drift check follow (P7.3, P7.4);
- edits stay in the browser's `localStorage`, one entry per story, as a prototype for the editor (roadmap M5: "projects and scripts stored in localStorage"); the story's files never change; edits whose stored words have changed since are kept apart as **stale** and never applied (P7.2);
- the cost of an edit is measured: live in the inspector (*laid out in … ms, on screen after … ms*) and as a run over three reference stories on `/lab/drift`, in Inter and Lora, against the target of **50 ms per assembly** (P7.5, P7.6).

Decision record: [ADR-009](../../../../technical-architecture/adr-009-text-measure-and-fonts.md) (point 2: browser first, "that serves live editing without a round trip"; consequence: the stored and the measured layout may differ, the player shows both). Module doc: [text-and-fonts.md](../../text-and-fonts.md) (US-TF-004).

Rules to follow (link, not copy):

- [root AGENTS.md](../../../../../AGENTS.md): coding standards (no `any`, immutable updates, files under 800 lines, functions under 50 lines, no `console.log`, no magic values), security (validate external input with Zod at a boundary: `localStorage` is one), testing, git, *Before you finish*;
- [packages/story-core/AGENTS.md](../../../../../packages/story-core/AGENTS.md): pure engine (no DOM, no clocks), everything public through `src/index.ts`, tests in `src/__tests__/`;
- `apps/story`: the `@/` alias for `src/`; tests are `src/**/*.test.ts` (Vitest, `environment: 'node'`, no `.tsx` test files: render with `createElement`; `renderToStaticMarkup` in node, `render` / `renderHook` from `@testing-library/react` under `// @vitest-environment jsdom`; `fireEvent`, `user-event` is not installed). Client components and hooks start with `'use client'`. Only `@visual-flow/story-core` (the index) is imported from apps. Patterns: `components/__tests__/story-viewer-layout.test.ts` (a viewer with a fake `document.fonts` and a fake `OffscreenCanvas`), `use-layout-choice.test.ts`, `lib/measure/__tests__/measured-layout-stored.test.ts` (the 12 hand answers and the 10 drafts read from disk).

What earlier phases left:

- **P3**: `useTextMeasurer(fontId, sample)` keeps one canvas measurer object while the faces of the sample's characters are loaded; its width cache (5000 entries) then holds every text measured so far. A sample that gains a character of a script not yet loaded gives the estimate until it loads, then a new measurer (empty cache). P3's review noted for P7: "after a failed font load, the hook falls back to the estimate for one round when the sample gains a new character".
- **P4**: `layoutSourceOf(stored, answer)`, `assembleMeasured(source, stored, measurer, font)` (timed: `ms` is the assembly, its checks and the box comparison), `useMeasuredProject` (memoised per stored project, source, measurer and font; never on the server or the first render; `waiting` while the measurer is the estimate), `useLayoutChoice`, `LayoutSwitch`, `useTextFit` (results per layout, key frame and font), `/lab/drift`. P4.5 recorded the assembly of *Monthly planning board* in the player's dev server at 32 to 107 ms (first assemblies after a page load) and 27.8 ms on `/lab/drift`; P6.9: 33.5 ms (Inter) and 36.6 ms (Lora) on `/lab/drift`, and "no layout pass over 50 ms".
- **P6**: overflow faults (`text cut off with "…"`, `text cut off after two lines`, `body text longer than its box`) come with every assembly (`assembleFreeStory(...).faults`), shown under the switch (*Checks of the layout made here*); the stage clamps cut texts; the long-text fixture on `/lab/drift`.

Where the texts are (checked 2026-12-19 on `4990b1f` with scratch scripts, not committed, over the 12 hand answers, the 10 drafts and the long-text fixture):

- A spec v3 answer is `{ title, templates?, elements, snapshots, scenes, transitions, palette?, icons? }`. Words the engine measures sit in four places: an element's own `content` (`text.text`, `lane.title`, `figure.label`/`prefix`/`suffix`/`value`, `chip.text`, a panel preset's `title`, `name`, `caption`, `role`, `state`, `note`, `price`, `per`, `badge`, `features[]`), the children of a panel (the same, one level down), the `with` values of an element that `use`s a template (`{ "id": "audience", "use": "chapter", "with": { "name": "Audience", "icon": "lucide:users" } }`: `name` fills `{{name}}` of a text child, `icon` an icon), and a picture's `texts` (the title morph: `snapshots[p8].texts.title = "Team board · November"` in *Monthly planning board*, drawn as the element `title--text-2`). A template's own words (no slot) are shared by every element that uses it (`fa-keep-goal`: template `goal`, child `name`, "Plant 10,000 trees", drawn as `goal--name`).
- Engine ids follow from the answer: a template's children are `<element>--<child>` (`audience--name`), a preset's parts `<panel>--<part>` (`st--state`), a text's new wording `<text>--text-<n>`; a panel's inline children keep their own ids and their panel is shown with them.
- Counted under D2's rules: 7 to 21 element fields per hand answer (*Monthly planning board* 21 + 1 picture field, *A place with a route* 17 of which 1 number, *Launch review* 7), 1 template field (`fa-keep-goal`), 6 picture fields over the drafts, 15 number fields (figure values). The words inside drawings (`kind: 'drawing'`, SVG `parts[].text`: the task cards of *Monthly planning board*) are not measured by the engine and are not editable (D1).
- **The Script lab holds no v3 answer.** It compiles story scripts (`useCompiled` → `compileScript`: story-script verbs, `place`, spec v2), which keep the estimate (ADR-009, master plan *Out of scope*), and it draws `LabStage` with the stored layout. The measured layout, the switch and the inspector live in `StoryViewer`, used by the player and the gallery's *Play*. So editing goes there (D1, Deviation 1).

## Design

### D1. Where editing happens, and what is editable

**Where:** in the inspector of `StoryViewer` (*How this frame was made* → *Texts*), wherever the viewer lays a story out here: the player's *Frame areas* stories and the gallery's v3 versions in *Play* (hand versions and model drafts). The caller names the story with `editKey` (D5); without it, or without an answer, there is no *Texts* part and nothing changes. Not in the Script lab (it holds no v3 answer and runs on the estimate), not on the stage (the stage's clicks drive menus; typing into a box under a camera transform is the editor's work, M5), not in gallery stills, judge stills, `/review/frames` or `/lab/drift` (they show stored layouts).

**Editable:** the words the engine measures and the stage draws, at their place in the answer (D2): texts, lane titles, figure (stat) labels, prefixes, suffixes and values, chips, a preset panel's words, and a picture's `texts`. **Not editable:** the speech and its captions (speech segments time the story and match a voice; they are the narration's, `script-to-draft`), snapshot and scene titles (never drawn on the stage), the story's `title`, the words inside drawings (not measured), a figure's per-picture count value (`snapshots[].states[id].value`: a number the count animates to, not words), icons, tones and every other field.

**Where an edit is drawn:** only in the layout made here. *Measured here* draws the answer with the edits; *Stored* stays the stored file, as the server made it. The switch says so whenever there are edits (D5).

### D2. The text fields of an answer (story-core, `free/text-fields.ts`)

The engine owns the answer's format (templates, presets, the title morph), so the list of its text fields lives in story-core, pure, beside `free/fields.ts`.

```ts
// packages/story-core/src/free/text-fields.ts
/** Where a text field is written: an element's own words (its content, its panel's children or its template's `with`), a template's own words (shared by every element that uses it), or a picture's `texts` (new words of a header text from that picture on). */
export type TextFieldScope = 'element' | 'template' | 'picture';

export interface AnswerTextField {
  /** Its address in the answer (D2 *Keys*), stable when elements are reordered. */
  key: string;
  /** The value as written: words, or a figure's number. */
  value: string | number;
  scope: TextFieldScope;
  /** The top-level elements of the answer that draw it (one for `element` and `picture`; every user for `template`). */
  elementIds: readonly string[];
  /** `template`: the template's name. */
  template?: string;
  /** `picture`: the snapshot whose `texts` holds it. */
  snapshotId?: string;
  /** What to call it in the inspector (D2 *Labels*). */
  label: string;
}

/** The text fields of a spec v3 (or free) answer, in written order: elements (depth first through panel children), then templates (in key order), then pictures' `texts`. `[]` for anything that is not an answer. */
export function answerTextFields(answer: unknown): AnswerTextField[];

/** New values by field key. */
export type TextEdits = Readonly<Record<string, string | number>>;

/** The answer with `edits` written at their fields, copied along each path (the input is never changed); `answer` itself (the same object) when no edit applies. An edit applies when its key is a field of `answerTextFields(answer)`, its value has the field's type (string or number) and differs from it. */
export function withTextEdits(answer: unknown, edits: TextEdits): unknown;
```

**Which strings are text fields.** An *element-like node* is a top-level element or a panel child: a record with a non-empty string `id`.

- A node with `use` (a string) and no `content`: each `with[name]` whose value is a string or a finite number and whose `name` is a **text slot** of the template `use` names. A node with both `use` and `content`: its `content` only (it replaces the template's, `templates.ts` `instance`).
- A node with `content` (a record), by `content.kind`:

  | Kind | Keys |
  |---|---|
  | `text`, `chip` | `text` |
  | `lane` | `title` |
  | `figure`, `stat` | `label`, `prefix`, `suffix` (strings), `value` (a finite number) |
  | `panel` with a string `preset` | `title`, `name`, `caption`, `sublabel`, `role`, `state`, `note`, `price`, `per`, `badge`, `label`, `prefix`, `suffix` (strings), `value` (a finite number), and each string of `features` (by index) |
  | `panel` (any) | each element-like node of `children`, recursively |
  | anything else (`icon`, `shape`, `path`, `drawing`, `list`, …) | none |

  A key counts only when its value has the type in the table (`value` only as a number; a string `value` is a slot or not drawn). Inside `elements`, a string holding `{{` is not a field (never in a stored answer; a template-only form).
- **Templates** (`templates.<name>`, a record with `content`): the same walk over the template; a string with no `{{` is a field of scope `template`; a string with a slot is not (its value comes from each element's `with`). A child that `use`s another template inside a template gives `with` fields of scope `template` when their values hold no slot.
- **Text slots of a template** (`textSlots(name)`, internal): the slot names (`{{ name }}`, the `SLOT` pattern of `templates.ts`) found in the strings of the template's content at the keys of the table, recursively through its panel children, plus, for a child that `use`s another template, the slots inside its `with` values whose key is a text slot of that template (at most 4 templates deep, as `MAX_DEPTH` in `templates.ts`; a cycle stops there). So `with.icon`, `with.tone`, `with.fill` are never fields; `with.label` of a drawing template is not either (a drawing has no keys in the table).
- **Pictures**: each string of `snapshots[i].texts` (snapshot with a string `id`) is a field of scope `picture`, `snapshotId` the snapshot's id, `elementIds` `[<the text's id>]`.
- **Users of a template** (`elementIds` of a `template` field): the top-level elements whose node or any panel child down their tree `use`s it, directly or through another template that uses it (at most 4 deep), in written order.

**Keys.** The path from the answer's root, one segment per step, joined by `/`: an object key as `encodeURIComponent(key)`; an array item that is a record with a non-empty string `id` as `#` + `encodeURIComponent(id)`; any other array item as its decimal index. Examples: `elements/#audience/with/name`, `elements/#title/content/text`, `elements/#plan/content/features/2`, `elements/#board/content/children/#t1/with/name`, `templates/goal/content/children/#name/content/text`, `snapshots/#p8/texts/title`. Resolving a key walks the same way: `#id` is the first item of the array with that id, a number on an array is an index, anything else a property. A second array item with an id already seen in that array gives no fields (the assembly faults duplicate ids anyway).

**Labels.** `element`: the segments after `elements/#<id>`, without `content`, `children` and `with`, `#x` written `x`, an index `i` written `i + 1`, joined by ` › ` (`with/name` → `name`; `content/text` → `text`; `content/children/#words/content/text` → `words › text`; `content/features/2` → `features › 3`). `template`: `template <name> › ` and the same rule on the segments after `templates/<name>` (`template goal › name › text`). `picture`: `<text id> in picture <snapshot id>` (`title in picture p8`).

**`withTextEdits`** computes the fields once, then for each applicable edit copies the containers along the key's path (`{ ...record }`, `[...array]`) and sets the value; unchanged branches keep their identity.

### D3. Local edits: storage, live and stale (`apps/story/src/lib/text-edits/edit-store.ts`)

```ts
/** One local edit: the field's value when it was made (`from`) and the author's (`to`). */
export interface TextEdit { from: string | number; to: string | number }
export type EditMap = Readonly<Record<string, TextEdit>>;
/** A saved edit whose field no longer has its `from` value (or no longer exists): kept, never applied. */
export interface StaleEdit { key: string; edit: TextEdit; now: string | number | null; label: string }

export const TEXT_EDITS_PREFIX = 'visual-story:text-edits:v1:';
/** At most this many edits per story. */
export const MAX_EDITS = 200;
/** At most this many characters in one edited text. */
export const MAX_TEXT = 1000;

export const editsStorageKey = (editKey: string): string => `${TEXT_EDITS_PREFIX}${editKey}`;
/** `window.localStorage`, or null on the server or when reading it throws (some private modes). */
export function browserStorage(): Storage | null;
/** The saved edits of a story; `{}` when there are none. Malformed JSON or a value that fails the schema: `{}` and the READ notice (the item is left as it is until the next write). */
export function readEdits(storage: Storage | null, editKey: string): { edits: EditMap; notice: string | null };
/** Saves the edits of a story, or removes its item when `edits` is empty; returns a notice when it could not (no storage, a full storage), else null. */
export function writeEdits(storage: Storage | null, editKey: string, edits: EditMap): string | null;
/** Live edits (`to` by key; the field exists and its value equals `from`) and stale ones, in field order then key order. */
export function splitEdits(fields: readonly AnswerTextField[], edits: EditMap): { live: Record<string, string | number>; stale: StaleEdit[] };
/** What the author typed into `field`, as the value to save, or why it is refused. */
export function parsedEdit(field: AnswerTextField, text: string): { ok: true; to: string | number } | { ok: false; notice: string };
```

- **Scope of a key:** one entry per story and browser origin: `visual-story:text-edits:v1:<editKey>`, `editKey` = `frame-areas/<fa-id>` in the player, `gallery/<patternId>/<versionId>` in the gallery (D5). The story id is not enough: all v3 drafts have the id `v3-story`. Another port (3001 against 3011) is another origin and keeps its own edits.
- **Value:** `{ "version": 1, "edits": { "<field key>": { "from": <stored value>, "to": <author's value> } } }`, checked with Zod on read: `z.object({ version: z.literal(1), edits: z.record(z.string().min(1).max(500), z.object({ from: z.union([z.string(), z.number()]), to: z.union([z.string().max(MAX_TEXT), z.number()]) })) })` plus at most `MAX_EDITS` keys. Worst case about 200 KB per story.
- **Notices** (exact strings, exported as constants):
  - `READ_NOTICE = 'The saved edits of this story could not be read and are ignored.'`
  - `NO_STORAGE_NOTICE = 'This browser keeps no edits (no local storage); your edits stay until the page is closed.'`
  - `writeNotice(message) = \`Not saved in this browser (${message}); your edits stay until the page is closed.\``
  - `EMPTY_NOTICE = 'A text cannot be empty; the stored words stay.'`
  - `BRACES_NOTICE = 'Double braces {{ }} are not allowed in words.'`
  - `NUMBER_NOTICE = 'A number is needed here.'`
  - `TOO_LONG_NOTICE = \`At most ${MAX_TEXT} characters.\``
  - `TOO_MANY_NOTICE = \`At most ${MAX_EDITS} edits per story; set some back to the stored words first.\``
- **`parsedEdit`:** a number field: `text.trim() === ''` or `!Number.isFinite(Number(text))` → `NUMBER_NOTICE`; else `Number(text)`. A string field: `text.trim() === ''` → `EMPTY_NOTICE` (an empty `texts` entry would fail the assembly, and an empty title draws nothing); `text.includes('{{') || text.includes('}}')` → `BRACES_NOTICE` (a template's words with a slot would make every user fault); `text.length > MAX_TEXT` → `TOO_LONG_NOTICE`; else the text as typed (not trimmed; the stage collapses white space).
- **Stale edits** (the stored answer changed under them: a regenerated draft, a hand edit of the file): an edit is live only while its field exists and holds exactly `from`. Otherwise it is stale: never applied, listed with what the field holds now (`now`, null when the field is gone), discarded only by the author (D6). An edit made again on a stale field replaces it with `from` = the field's current value.
- **Never written to the stored files:** nothing in P7 sends an edit over the network; the hook only reads and writes `localStorage` (a test asserts `fetch` is never called).

### D4. The hooks

```ts
// apps/story/src/components/use-text-edits.ts
'use client';
export interface TextEditsState {
  /** An edit key and an answer: the story can be edited here. */
  isEnabled: boolean;
  /** `answerTextFields(stored)`; [] when not enabled. */
  fields: readonly AnswerTextField[];
  /** The stored answer with the live edits; the stored answer itself (the same object) when there are none. */
  answer: unknown;
  live: Readonly<Record<string, string | number>>;
  stale: readonly StaleEdit[];
  /** How many live edits. */
  count: number;
  /** +1 each time the edits change (read from storage, set, reset, discarded): a layout follows. */
  revision: number;
  /** `now()` when the author last changed the edits; null after a read from storage and before any change. */
  appliedAt: number | null;
  /** The last refusal or storage problem; null after a change that worked. */
  notice: string | null;
  setText(key: string, text: string): void;
  /** Back to the stored words. */
  reset(key: string): void;
  discardAll(): void;
  /** One stale edit, or all of them. */
  discardStale(key?: string): void;
}
export function useTextEdits(editKey: string | null, stored: unknown, options?: { storage?: Storage | null; now?: () => number }): TextEditsState;
```

- `isEnabled = editKey !== null && stored !== undefined && stored !== null`. `fields = useMemo(() => (isEnabled ? answerTextFields(stored) : []), [isEnabled, stored])`.
- State: `edits: EditMap` (starts `{}`), `revision` (0), `appliedAt` (null), `notice` (null); a ref holds the current `edits` so handlers write storage synchronously.
- **Read** in an effect on `[editKey]` (never during render, so the server markup and the first client render have no edits and no hydration mismatch): not enabled → edits `{}`; else `readEdits(storage, editKey)`; set edits and notice; `revision + 1` when the read edits are not empty. `storage` = `options.storage` when given (`null` included), else `browserStorage()`, resolved inside effects and handlers only. `now` = `options.now ?? (() => performance.now())`.
- `{ live, stale } = useMemo(() => splitEdits(fields, edits), [fields, edits])`; `answer = useMemo(() => (Object.keys(live).length === 0 ? stored : withTextEdits(stored, live)), [stored, live])`.
- **Change** (`setText`, `reset`, `discardAll`, `discardStale`): compute the next map from the ref; `writeEdits` (a returned notice is set, the change still holds for the session); ref and state set; `revision + 1`; `appliedAt = now()`; `notice` = the write notice or null. `setText(key, text)`: no field with `key` → nothing; `parsedEdit` refuses → only `notice`; `to === field.value` → like `reset(key)`; a new key while `Object.keys(edits).length >= MAX_EDITS` → `TOO_MANY_NOTICE`; else `{ ...edits, [key]: { from: field.value, to } }`. Nothing happens when not enabled.

```ts
// apps/story/src/components/use-edit-drafts.ts
'use client';
/** How long after the last keystroke an edit is applied. */
export const EDIT_DEBOUNCE_MS = 200;
export interface EditDrafts {
  /** What the inputs show while typing, by field key, until the edit is applied. */
  drafts: Readonly<Record<string, string>>;
  change(key: string, text: string): void;
  /** Applies every pending draft now (Enter, leaving a field). */
  commit(): void;
}
export function useEditDrafts(apply: (key: string, text: string) => void, delay?: number): EditDrafts;
```

Drafts live in the *Texts* part, not in the viewer, so a keystroke re-renders only that part; the stage, the rail and the assembly see an edit once per pause. `change`: drafts `{ ...drafts, [key]: text }`, the pending map (a ref, insertion order) gets `key → text`, one timer restarts at `delay`. The timer or `commit()`: clears the timer, calls `apply(key, text)` for each pending entry in order (the latest `apply`, kept in a ref), empties the pending map and the drafts (the input then shows the applied or the refused value: a refusal shows the stored words and the notice). Unmount: clears the timer and applies what is pending without setting state (the viewer's hook writes storage synchronously, so an edit typed just before switching story is kept).

```ts
// apps/story/src/lib/text-edits/frame-fields.ts (pure)
/** An answer element is shown when an engine element with its id or an id under it (`<id>--…`) is shown. */
export function isOwnerShown(owner: string, shownIds: readonly string[]): boolean;
/** The fields of the frame: an owner shown, and for a picture field the frame's snapshot is its snapshot or one of its steps (`<id>--…`); every field when `every`. */
export function frameFields(fields: readonly AnswerTextField[], shownIds: readonly string[], snapshotId: string, every?: boolean): AnswerTextField[];
export interface FieldGroup { title: string; owner: string | null; fields: AnswerTextField[] }
/** Element and picture fields under their element (title: its id, owner: its id), template fields under `template <name> (used by a, b)` (owner null); groups in the order of their first field. */
export function fieldGroups(fields: readonly AnswerTextField[]): FieldGroup[];
/** The faults that name the element `owner` or one of its parts (`"<owner>"` or `"<owner>--`). */
export function faultsOf(owner: string, faults: readonly string[]): string[];
```

### D5. The viewer draws the edits

`StoryViewer` (change):

- new prop `editKey?: string`: "The story's name for its local text edits (`localStorage`); with `layoutAnswer` and `frames`, the inspector can edit its texts."
- `const edits = useTextEdits(layoutAnswer !== undefined ? (editKey ?? null) : null, layoutAnswer);` then `const layout = useLayoutChoice(project, edits.answer, shownFont);`. Without edits `edits.answer` is `layoutAnswer` itself, so every memo sees what it saw in P6: **no edits, no change** (tested).
- `LayoutSwitch` gets `edits={edits.count}` and `isRefreshing={layout.isRefreshing}`.
- The inspector gets `texts` (D6) when `edits.isEnabled && layout.hasSource`.

`useLayoutChoice` (change): **keep the last measured layout while new letters load.** An edit that brings a character of a script whose faces are not loaded makes `useTextMeasurer` give the estimate until they load, so `useMeasuredProject` turns `waiting` and the viewer would fall back to the stored layout (without the edits) for that time; after a failed load it does so for one round (P3's nit). So `useLayoutChoice` keeps the last `ready` layout of the same `project` and `font` (state set during render, the React pattern for information from earlier renders: `if (measured.status === 'ready' && held?.layout !== measured) setHeld({ project, font, layout: measured })`) and, while `measured` is `waiting` with a held layout of that project and font, uses the held one. `LayoutState` gets `isRefreshing: boolean` (true exactly then); its `measured` is the one used (the held layout while refreshing). A font change still shows the stored layout until the new font is measured (the held layout is another font's).

`LayoutSwitch` (change): props `edits?: number` (default 0) and `isRefreshing?: boolean` (default false). With `edits > 0`: after the status line `<span data-testid="layout-edits" className="rounded bg-amber-100 px-1.5 text-amber-900">` with `${n} local text edit${n === 1 ? '' : 's'}: only in Measured here; the story's files are unchanged`. With `isRefreshing` and a `ready` status: the status line ends with ` · measuring new letters…`.

Callers:

- `Player`: `editKey={current.version === 'v1' && isFrameAreaId(fixtureId) ? \`frame-areas/${fixtureId}\` : undefined}`.
- `VersionBlock`: `Body` passes `patternId` and `version.id` to `Played`, which passes `editKey={\`gallery/${patternId}/${versionId}\`}` (used only for v3 sources, since only they have a `layoutAnswer`).

### D6. The *Texts* part of the inspector

```ts
// apps/story/src/components/TextEditPart.tsx
export interface TextEditView {
  edits: TextEditsState;
  /** The faults of the layout made here (ready or failed), shown under the element they name. */
  faults: readonly string[];
  /** The measured layout is drawn: edits are visible. */
  isMeasuredShown: boolean;
  timing: EditTiming;
}
export function TextEditPart(props: TextEditView & { shownIds: readonly string[]; snapshotId: string }): JSX.Element;
```

`FrameInspector` gets `texts?: TextEditView` (doc comment: "When given, the texts of this frame can be edited here; edits stay in this browser") and renders `{texts ? <TextEditPart {...texts} shownIds={elements.map((element) => element.id)} snapshotId={snapshotId} /> : null}` right after the font picker (the ids it already computes with `shownElements`).

Markup, `<section data-testid="text-edits" className="text-slate-700">`:

1. `<p>` with `<span className="font-medium">Texts</span>`, then `<span data-testid="text-edits-count">` `${n} local edit${n === 1 ? '' : 's'}` (n = `edits.count`), then, when n > 0, a button `Discard all edits`; clicked, it becomes `` `Discard ${n} ${n === 1 ? 'edit' : 'edits'}?` `` with buttons `Yes` (`discardAll()`) and `No`.
2. `<p className="text-xs text-slate-500">Edits stay in this browser and are drawn in Measured here; the story's files do not change.</p>`; when `edits.count > 0 && !isMeasuredShown`: `<p>The stored layout is shown: your edits are not in it.</p>`.
3. `edits.notice` in `<p role="status" className="text-amber-800">`.
4. A checkbox `Every text of the story` (state of the part, off by default): off → `frameFields(fields, shownIds, snapshotId)`, on → every field.
5. Per `fieldGroups(...)`: `<fieldset data-group={title}>` with `<legend>` the title; for an element group, `faultsOf(owner, faults)` as `<ul className="text-red-700">`; then per field a `<label>` (the field's `label`) and:
   - a string: `<textarea rows={value.length > 60 ? 3 : 1} maxLength={MAX_TEXT} data-field={key}>`; a number: `<input type="number" data-field={key}>`;
   - value: `drafts[key] ?? String(edits.live[key] ?? field.value)`;
   - `onChange` → `change(key, event.target.value)`; `onBlur` → `commit()`; `onKeyDown` Enter without Shift → `preventDefault()`, `commit()`;
   - when `key in edits.live`: `<span className="rounded bg-amber-100 px-1 text-xs">edited</span>` and a button `Stored words` (`reset(key)`).
6. No field in the frame: `<p>No text of this frame can be edited here.</p>`.
7. When `edits.stale.length > 0`: `<details data-testid="stale-edits">` (component `StaleEditList.tsx`) with `<summary>` `${n} saved ${n === 1 ? 'edit no longer matches' : 'edits no longer match'} the stored story`, one `<li>` per stale edit: `${label}: the stored words were "${from}", now ${now === null ? 'gone' : `"${now}"`}; yours: "${to}"` and a button `Discard` (`discardStale(key)`), then a button `Discard all of them` (`discardStale()`).
8. When `timing.assemblyMs !== null`: `<p data-testid="edit-timing">` `Last edit: laid out in ${assemblyMs.toFixed(1)} ms, on screen after ${screenMs === null ? '—' : \`${screenMs.toFixed(0)} ms\`}`, red (`text-red-700`) when `assemblyMs > EDIT_TARGET_MS` (D8).

**Faults live.** The assembly's checks are P6's faults; they come with every assembly, so after an edit the switch's *Checks of the layout made here* and the element's group list them at once (a long title: `text cut off with "…"`; a long body in a panel: `body text longer than its box`).

**Timing of an edit** (`apps/story/src/components/use-edit-timing.ts`):

```ts
'use client';
export interface EditTiming { assemblyMs: number | null; screenMs: number | null }
/** The assembly time of the layout drawn after the author's last change, and the time from that change to the first frame painted with it. */
export function useEditTiming(revision: number, appliedAt: number | null, measured: MeasuredLayout, isRefreshing: boolean, options?: { frame?: (callback: () => void) => () => void; now?: () => number }): EditTiming;
```

`assemblyMs` = `appliedAt !== null && measured.status === 'ready' && !isRefreshing ? measured.ms : null`. An effect on `[revision, appliedAt, measured, isRefreshing]`: when those hold and no screen time is recorded for this `revision`, `frame(() => setScreen({ revision, ms: now() - appliedAt }))` (default `frame`: `requestAnimationFrame` with its cancel; `now`: `performance.now`); `screenMs` is that `ms` when its revision is the current one, else null.

**The drift check after an edit.** `useTextFit`'s `TextFitAt` gets `edition?: number` (default 0) and its key becomes `` `${layout}|${snapshotId}|${font}|${layout === 'measured' ? edition : 0}` ``, so a check of the measured layout before an edit is never shown as one of the layout after it (the stored layout does not change with edits). `StoryViewer` passes `edition: edits.revision` and runs the check by itself once per author's change: an effect that calls `textFit.check()` when `frames` is given, `edits.appliedAt !== null`, `edits.revision` differs from the last revision checked this way (a ref), the measured layout is shown, `!layout.isRefreshing`, the story is paused at a still and not waiting for maps, and `!textFit.isChecking` (then it records the revision). The *Text fit* table then lists the edited text's fit without a click.

### D7. Cost per edit and the 50 ms target

**Measured on the base** (`4990b1f`, 2026-12-19, Node 24.11.1, scratch script not committed): `assembleFreeStory` of the stored hand answers with `perCharMeasurer(0.507)` behind a width cache like the canvas measurer's; first the assembly with a fresh measurer (after two other stories, so the code is compiled), then 25 edits of the first text (words added), the measurer kept; `freeFaults` timed apart on the edited project.

| Story | Elements | Snapshots | First assembly, fresh measurer | Per edit, median (max) | of which checks (`freeFaults`) | Estimate, per assembly | Measurer calls per edit, cache misses |
|---|---|---|---|---|---|---|---|
| Monthly planning board | 52 | 12 | 23.1 ms | 15.7 ms (19.2) | 10.7 ms | 14.5 ms | 554, 1 |
| A place with a route | 30 | 16 | 17.8 ms | 7.5 ms (10.2) | 6.0 ms | 7.1 ms | 158, 1 |
| Launch review | 19 | 4 | 2.7 ms | 2.2 ms (2.5) | 1.2 ms | 2.0 ms | 189, 1 |
| Quarterly results | 6 | 4 | 9.0 ms | 0.9 ms (1.4) | 0.3 ms | 0.9 ms | 25, 1 |

What it says:

- An edit costs about what a layout with the estimate costs: with a warm measurer only the changed text is measured anew (1 cache miss), so **measuring is not the cost; the layout and its checks are**. The checks are about two thirds of it (planning board 10.7 of 15.7 ms).
- The browser runs this code more slowly than Node: P6.9 recorded the planning board's first assembly on `/lab/drift` at 33.5 ms, against 23.1 ms here (×1.45). So an edit of the planning board should take about 23 ms in the dev server, under the target with room. The 74 to 107 ms of P4.5 were first assemblies after a page load (code not yet compiled, an empty width cache), not edits.
- Typing must not pay it per keystroke: the debounce (200 ms) keeps the assembly to once per pause, and the drafts sit in the *Texts* part, so a keystroke re-renders only that part.

**Recommendation, built in P7:** the assembly stays on the main thread, in `useMeasuredProject`'s memo, once per applied edit, with the same measurer object (its cache warm), after the 200 ms debounce; checks in the same pass, so faults are always those of the drawn layout.

Rejected:

- **A worker**: the canvas measurer needs the loaded faces and the tabular widths read from the page (P5.fix-tabular) inside the worker, and the project (up to about 1 MB for the planning board) would be cloned back on every edit; it would only hide a cost that is already under the target.
- **Incremental assembly**: areas form one chain over the pictures (a header stays across scenes; `auto` tracks; a panel label's size is decided by the key frames around it, P6.fix2), so an edit of one text can change any picture; re-running a part would need the engine's dependencies kept by hand.
- **A longer debounce**: it hides nothing that is slow (the assembly runs once either way) and makes the picture feel late.

**Method (P7.5, P7.6):** `/lab/drift` → *Time text edits* assembles each of three reference stories (*Monthly planning board*, *A place with a route*, *Launch review*) once with a fresh canvas measurer (the first layout), then 20 times with one text edited each time (the measurer kept), and reports the first, the median, the largest and how many are over 50 ms; run in Inter and Lora. The time measured is `assembleMeasured`'s `ms` (assembly, checks, box comparison), the number the inspector shows. By hand, the inspector's *on screen after* time of a few edits of the planning board, which adds React's drawing of the stage, the rail and the inspector.

**Target:** median and largest per-edit assembly under 50 ms for each of the three stories, in Inter and Lora, on the dev server. **If missed:** recorded as a plan item for the lead, with the next step designed but not built: assemble without checks first and run the checks afterwards (`assembleFreeStory(..., { checks: false })` and the faults in a second, deferred pass), which removes about two thirds of the cost. The *on screen* time is recorded, not targeted; if it is far above the assembly (the rail redraws one small stage per key frame), that is noted as a plan item too.

### D8. The edit timing run (`/lab/drift`)

```ts
// apps/story/src/lib/measure/edit-timing.ts (pure)
export interface EditTimes { id: string; label: string; fields: number; edits: number; firstMs: number; medianMs: number; maxMs: number; over: number }
/** The time an edit's assembly should stay under (TM P7). */
export const EDIT_TARGET_MS = 50;
/** Edits timed per story. */
export const TIMED_EDITS = 20;
/** The string fields to edit, `count` of them: with `n ≥ count` string fields, field `floor(i × n / count)` for i = 0 … count − 1; with fewer, field `i mod n`. */
export function timedFields(fields: readonly AnswerTextField[], count?: number): AnswerTextField[];
/** The words of an edit: `value` + " and more" `round` times (round ≥ 1), so each edit changes the layout's input. */
export function editedWords(value: string, round: number): string;
/** `assembleMeasured` of `source` once (the first layout), then once per timed field with that field edited (`withTextEdits` from the stored answer; round = 1 + floor(i / n)), the measurer kept. Throws `Error(\`${label} did not lay out here: ${first fault}\`)` when the first layout fails. */
export function timeEdits(source: LayoutSource, stored: Project, measurer: TextMeasurer, font: FontId, label: string, count?: number): EditTimes;
/** `Font: <label>`, a blank line, then the table. */
export function markdownEditTimes(font: FontId, rows: readonly EditTimes[]): string;
```

`medianMs` is the middle of the sorted times (`sorted[Math.floor(n / 2)]`), `maxMs` the largest, `over` how many are above `EDIT_TARGET_MS`; `edits` is the number timed, `fields` the story's field count (all scopes). Report (one decimal):

```
Font: <label>

| Story | Text fields | Edits | First layout ms | Median ms | Max ms | Over 50 ms |
|---|---|---|---|---|---|---|
| Monthly planning board | 22 | 20 | 41.2 | 23.0 | 30.1 | 0 |
```

Components (`apps/story/src/components/lab/drift/`):

- `EditTimingRun.tsx` (`'use client'`, under 90 lines): `EDIT_TIMING_IDS = ['fa-planning-board', 'fa-place-route', 'fa-launch-review'] as const`; state `font` (`'inter'`), `run: { queue: FrameAreaId[]; rows: EditTimes[] } | null`, `error`. A select *Font* (the twelve, `FONT_IDS` order) and a button `Time text edits` (disabled while the queue is not empty). `<p data-testid="edit-timing-status">`: `Timing <label>…`, `Done`, `Error: <message>` or `Not run yet`. With rows: `<pre data-testid="edit-timing-report">{markdownEditTimes(font, run.rows)}</pre>`. The head of the queue: `<EditTimingStory key={\`${head}|${font}\`} id={head} font={font} onDone onError />`.
- `EditTimingStory.tsx` (`'use client'`, under 60 lines, renders nothing): `stored = frameAreaStory(id)` (memo), `answer = useFrameAreaAnswer(id)`, `source = layoutSourceOf(stored, ready answer)` (memo), `measurer = useTextMeasurer(font, source === null ? '' : answerText(source.answer), source === null ? { fonts: null } : undefined)`. An effect: answer `failed` → `onError(\`The answer of ${label} could not be loaded.\`)`; a source and `measurer !== estimateMeasurer` and not yet run (a ref) → `setTimeout(…, 0)` (so the page paints the status first), then `onDone(timeEdits(source, stored, measurer, font, label))`, a throw → `onError(message)`.
- `apps/story/src/app/lab/drift/page.tsx` (change): renders `<DriftCheck />` and below it `<EditTimingRun />`; doc comment gains "and the time of a text edit's layout (TM P7)".

### D9. Not done, on purpose

- **Undo:** none beyond what is above: `Stored words` sets one field back, `Discard all edits` all of them, and the browser's own undo works inside a field while typing. Edits are by field, so setting a field back is the undo an author needs here; an undo history belongs to the editor (M5).
- **Editing on the stage**, and editing in the Script lab (D1).
- **Speech and captions** (D1).
- **Syncing two tabs:** the last write wins; another tab's edits are read on reload.
- **Edits on the server:** the model's checks, the gallery's stills, the judge and `/lab/drift`'s drift run never see them.

## Steps

### [x] P7.1 The text fields of an answer (story-core)

- Files:
  - `packages/story-core/src/free/text-fields.ts` (create, under 250 lines): `TextFieldScope`, `AnswerTextField`, `TextEdits`, `answerTextFields`, `withTextEdits` (D2). Internal: the key table by kind, `textSlots`, template users, key encoding and resolution, labels. Module comment names `story/text-and-fonts.md` (*Live text edits*). Pure; imports nothing from `verbs/` or `areas/`.
  - `packages/story-core/src/index.ts` (change): export `answerTextFields`, `withTextEdits` and the types from `./free/text-fields`.
- Tests: `packages/story-core/src/__tests__/free-text-fields.test.ts` (create), small answers written inline:
  - an element text `{ id: 'title', content: { kind: 'text', text: 'Plan', style: 'title' } }` → one field `{ key: 'elements/#title/content/text', value: 'Plan', scope: 'element', elementIds: ['title'], label: 'text' }`;
  - a lane (`title`), a figure (`label`, `prefix`, `suffix` strings; `value` 24 a number field), a chip (`text`): one field each with those keys; a figure whose `value` is the string `'24'` gives no `value` field;
  - a template use: template `chapter` (a panel with an icon child `{{icon}}` and a text child `name` `{{name}}`), element `audience` with `{ name: 'Audience', icon: 'lucide:users' }` → exactly `elements/#audience/with/name` (label `name`), not `icon`; a slot inside words (`"Year {{year}}"`) with `year: 2019` → a number field 2019;
  - a template's own words: template `note` with a text child `words` `'Fixed words'`, used by `a` and `b` → one field `templates/note/content/children/#words/content/text`, scope `template`, `template: 'note'`, `elementIds: ['a', 'b']`, label `template note › words › text`; a template used through another template (`outer` holds a child that uses `note`) counts the users of `outer`;
  - a panel with inline children (`board` holding a text child `t1` and a child `t2` that uses `chapter` with `name`) → `elements/#board/content/children/#t1/content/text` (label `t1 › text`) and `elements/#board/content/children/#t2/with/name` (label `t2 › name`), both owned by `board`;
  - presets: a `status` panel with `state`, `title`, `note` → three fields; a `plan` panel with `features: ['A', 'B']` → `…/content/features/0` and `/1` (labels `features › 1`, `features › 2`); a panel without `preset` and a `title` → no field;
  - a picture's texts: snapshot `p8` with `texts: { title: 'Team board · November' }` → `snapshots/#p8/texts/title`, scope `picture`, `snapshotId: 'p8'`, `elementIds: ['title']`, label `title in picture p8`;
  - not fields: a drawing's `parts[].text`, a drawing template's `with.label`, `with.tone`, snapshot and scene `title`, the answer's `title`, `snapshots[].states.x.value`, a string with `{{` inside `elements`;
  - order: elements (depth first), then templates, then pictures;
  - encoding: an element id `'a/b'` → key `elements/#a%2Fb/content/text`, and `withTextEdits` resolves it; a duplicate id in `elements` → fields of the first only;
  - not an answer: `null`, `[]`, `'x'`, `{ elements: 'x' }` → `[]`;
  - `withTextEdits`: `{}` → the same object (`toBe`); an edit of `elements/#audience/with/name` → that value changed, the input unchanged (deep-frozen with a recursive `Object.freeze`, no throw), `answer.templates` and `answer.snapshots` the same objects (`toBe`); an unknown key, a number for a string field, a value equal to the stored one → the same object; edits of a template's words, a picture's texts and `features/1` land at their paths;
  - end to end with `assembleFreeStory` (estimate): an answer with `chapter` used by `audience`, edited `with.name` → the project element `audience--name` has the new words; a template's words edited → `a--words` and `b--words` both have them; `snapshots/#p2/texts/title` edited → `title--text-2` has them; a figure's `value` edited to 30 → the stat's `value` is 30.
- Docs: `packages/story-core/AGENTS.md`: in the `free/` row, add "`text-fields.ts`: the text fields of an answer an author may edit (`answerTextFields`: keys by id, templates, presets, pictures' `texts`) and `withTextEdits` (TM P7)".
- Acceptance: `pnpm check` passes; the new tests fail on base (the module does not exist); `estimate-golden.txt` unchanged; no other test changes; `git diff --stat apps/` is empty.
- Commit: `feat(story): the text fields of an answer, and edits written into it (TM P7.1)`
- Parallel: no

### [x] P7.2 Local edits: storage and hooks

- Files:
  - `apps/story/src/lib/text-edits/edit-store.ts` (create, under 150 lines): D3 (types, constants, notices, `editsStorageKey`, `browserStorage`, `readEdits`, `writeEdits`, `splitEdits`, `parsedEdit`; the Zod schema).
  - `apps/story/src/lib/text-edits/frame-fields.ts` (create, under 80 lines): D4 (`isOwnerShown`, `frameFields`, `FieldGroup`, `fieldGroups`, `faultsOf`).
  - `apps/story/src/components/use-text-edits.ts` (create, under 130 lines): D4.
  - `apps/story/src/components/use-edit-drafts.ts` (create, under 60 lines): D4.
- Tests:
  - `apps/story/src/lib/text-edits/__tests__/edit-store.test.ts` (create, node; a fake `Storage` over a `Map`, with a switch that makes `setItem` throw `new DOMException('The quota has been exceeded.', 'QuotaExceededError')`):
    - `editsStorageKey('frame-areas/fa-agenda')` → `'visual-story:text-edits:v1:frame-areas/fa-agenda'`;
    - round trip: `writeEdits` then `readEdits` gives the same map and notice null; writing `{}` removes the item; nothing saved → `{}`;
    - `readEdits` of `'{'`, of `{ version: 2, edits: {} }`, of a `to` of 1001 characters, of 201 keys → `{}` and `READ_NOTICE`; the item is still there;
    - `writeEdits(null, …)` → `NO_STORAGE_NOTICE`; a throwing `setItem` → `writeNotice('The quota has been exceeded.')`; `readEdits(null, …)` → `{}`, notice null;
    - `splitEdits` with fields `a` ('Plan') and `b` (24): `{ a: { from: 'Plan', to: 'Plans' } }` → live `{ a: 'Plans' }`; from `'Old'` → stale with `now: 'Plan'` and the field's label; an unknown key → stale with `now: null`, label the key; order by field then key;
    - `parsedEdit`: string field `'  '` → `EMPTY_NOTICE`; `'a {{b}}'` → `BRACES_NOTICE`; 1001 characters → `TOO_LONG_NOTICE`; `' Plan '` → `' Plan '`; number field `'12.5'` → 12.5, `''` → `NUMBER_NOTICE`, `'abc'` → `NUMBER_NOTICE`, `'Infinity'` → `NUMBER_NOTICE`.
  - `apps/story/src/lib/text-edits/__tests__/frame-fields.test.ts` (create, node): `isOwnerShown('audience', ['audience--name'])` true, `(['audience'])` true, `(['audience-note'])` false; `frameFields`: an element field whose owner is not shown → out, with `every` → in; a template field with users `a`, `b` and only `b--words` shown → in; a picture field of `p3` in frame `p3` and `p3--step-1` → in, in `p4` → out; `fieldGroups`: element and picture fields of `title` in one group, a template group titled `template note (used by a, b)` with owner null, groups in first-field order; `faultsOf('east', ['… "east--name" …', '… "east" …', '… "easter" …'])` → the first two.
  - `apps/story/src/lib/text-edits/__tests__/answer-fields-stored.test.ts` (create, node; answers read as `measured-layout-stored.test.ts` does: the 12 hand answers with `readFrameAreaAnswer`, the 10 drafts from `frame-areas/drafts/`, and `long-texts.json`): for each answer, every field's key resolves (`withTextEdits(answer, { [key]: edited })` differs from `answer` at exactly that path); assembled with the estimate after every string field is set to `value + ' and more'` (one edit set per answer), the project is not null and, for every string field and every id `E` of its `elementIds`, some project element whose id is `E` or starts with `` `${E}--` `` holds the new words in `text`, `title`, `label`, `prefix` or `suffix`; for every number field set to `value + 1`, some such element is a `stat` with that `value`. The field counts of D7's three stories are pinned: planning board 22, place and route 17, launch review 7 (the Context's survey under D2's rules; a different count means the rules or the survey are wrong: stop and report it to the lead, do not change the pin to match).
  - `apps/story/src/components/__tests__/use-text-edits.test.ts` (create, jsdom, `renderHook`, the fake `Storage`, `now` counting 1, 2, 3 …, `vi.stubGlobal('fetch', vi.fn())`); the stored answer is the Launch review answer read from disk:
    - `editKey` null → `isEnabled` false, `fields` `[]`, `answer` `toBe` the stored answer, `setText` changes nothing;
    - the first render has no edits even with a saved entry; after the read effect, the saved live edit is applied (`answer.elements` `audience`'s `with.name` is the saved words), `revision` 1, `appliedAt` null;
    - `setText('elements/#audience/with/name', 'Audience and partners')` → `live` has it, storage holds `{ version: 1, edits: { …: { from: 'Audience', to: 'Audience and partners' } } }`, `count` 1, `revision` + 1, `appliedAt` the fake now; `setText` back to `'Audience'` → no edit, the item removed, `answer` `toBe` the stored answer;
    - refused texts (`'  '`, `'{{x}}'`) → `notice` the constant, storage not written, `revision` unchanged; the next good `setText` clears `notice`;
    - 200 saved edits on 200 keys of a made-up answer with 201 fields → a 201st key refused with `TOO_MANY_NOTICE`, a change of an existing key accepted;
    - a throwing `setItem` → `notice` the write notice, the edit still live;
    - `rerender` with a stored answer whose `audience` name is `'Readers'` → that edit is stale (`now: 'Readers'`), `answer` `toBe` the new stored answer; `discardStale()` removes it from storage;
    - `reset(key)` and `discardAll()` → storage item removed, `count` 0;
    - `rerender` with another `editKey` → reads that key's edits;
    - `fetch` was never called.
  - `apps/story/src/components/__tests__/use-edit-drafts.test.ts` (create, jsdom, `vi.useFakeTimers()`): `change('a', 'x')` → `drafts.a` `'x'`, `apply` not called; at 199 ms not called, at 200 ms called once with `('a', 'x')` and `drafts` `{}`; `change('a', 'x')`, 100 ms, `change('a', 'xy')` → one call `('a', 'xy')` at 300 ms; two keys → both applied in the order typed; `commit()` → applied at once, no call later; unmount with a pending draft → applied once; the latest `apply` passed in a `rerender` is the one called.
- Docs: none in this step (P7.3 writes *Live text edits*).
- Acceptance: `pnpm check` passes; the new tests pass and fail on base where they import the new modules; `git diff --stat packages/` is empty; nothing renders differently (no component changed).
- Commit: `feat(story): local text edits saved in the browser (TM P7.2)`
- Parallel: no

### [x] P7.3 The viewer draws the edits

- Files:
  - `apps/story/src/components/use-layout-choice.ts` (change): keep the last measured layout while new letters load; `isRefreshing` (D5). Under 75 lines.
  - `apps/story/src/components/LayoutSwitch.tsx` (change): `edits`, `isRefreshing` (D5).
  - `apps/story/src/components/StoryViewer.tsx` (change): `editKey`, `useTextEdits`, `useLayoutChoice(project, edits.answer, …)`, the switch's new props (D5). Under 340 lines.
  - `apps/story/src/components/Player.tsx` (change): `editKey` (D5).
  - `apps/story/src/components/lab/gallery/VersionBlock.tsx` (change): `patternId` and `versionId` to `Played`, `editKey` (D5).
- Tests:
  - `apps/story/src/components/__tests__/use-layout-choice.test.ts` (change), new `describe('while new letters load (TM P7.3)')` with a fake `document.fonts` whose `check(font, text)` is false for a text holding `Ж` until `release()`, and whose `load` waits for it: ready with the Launch review answer; `rerender` with a copy whose `title` text is `'Запуск'` → `measured` is the earlier ready layout (`toBe`), `isRefreshing` true, `base` its project, `shown` `'measured'`; after `release()` (in `act`) → a new ready layout with `'Запуск'` in it, `isRefreshing` false; a change of `font` to `'lora'` with Lora's faces loading → `measured.status` `'waiting'`, `base` `toBe` the stored project, `isRefreshing` false.
  - `apps/story/src/components/__tests__/layout-switch.test.ts` (change): `edits: 2` → `layout-edits` reads `2 local text edits: only in Measured here; the story's files are unchanged`; `edits: 1` → `1 local text edit: …`; `edits: 0` and omitted → no `layout-edits`; `isRefreshing` with a ready layout → status ends ` · measuring new letters…`; with `waiting` → no suffix.
  - `apps/story/src/components/__tests__/story-viewer-edits.test.ts` (create, jsdom; the stubs of `story-viewer-layout.test.ts`; `localStorage.clear()` after each; project `frameAreaStory('fa-launch-review')`, its answer read from disk, `frames: { origins: new Map() }`, `editKey: 'frame-areas/fa-launch-review'`; `words(id)` = `textContent` of `article[data-element-id="<id>"]` in the first `stage`, after clicking the rail's second item):
    - a saved live edit (`elements/#audience/with/name` from `'Audience'` to `'Audience and partners'`) → `words('audience--name')` is `Audience and partners`, `layout-edits` reads `1 local text edit: …`; click `Stored` → `Audience`, `layout-edits` still shown; click `Measured here` → the edit again;
    - a saved stale edit (from `'Readers'`) → `Audience`, no `layout-edits`;
    - no saved entry → no `layout-edits`, and the stage's markup equals that of a viewer without `editKey` (the P6 behaviour);
    - without `editKey`, a saved entry under that key is not applied;
    - `fetch` (stubbed) is not called by the viewer.
  - `story-viewer-layout.test.ts`, `story-viewer-font.test.ts`, `story-viewer-voice.test.ts`, `story-viewer-captions.test.ts`, gallery tests: pass unchanged.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`: a section *Live text edits* after *Layout in the browser*: where (D1: the inspector of the player's Frame areas stories and the gallery's v3 versions in *Play*; why not the Script lab), what is editable and what is not, that edits are drawn only in *Measured here* and the switch says so, the storage (key, value, limits, scope per story and browser origin, never sent anywhere), stale edits, the last layout kept while new letters load. *Measurers* table, Browser row, *Used by*: "live edits (later)" → "live text edits (P7)". *Code* table: `free/text-fields.ts`, `lib/text-edits/`, `use-text-edits.ts`, `use-edit-drafts.ts`. US-TF-004 stays `ToDo` → `InProgress`, its text: "In the player's inspector, changing a text lays the picture out again in the browser, without a round trip; the edits stay in this browser."
  - `docs/product-modules/story/storyline-playback.md`, *Layout switch*: one sentence: "With local text edits the switch says how many there are; they are drawn only in *Measured here* ([Live text edits](./text-and-fonts.md#live-text-edits))."
  - `AGENTS.md` feature map row *Story text and fonts*: code `packages/story-core/src/free/text-fields.ts` (the text fields of an answer), `apps/story/src/lib/text-edits/` (local edits), `components/use-text-edits.ts`, `use-edit-drafts.ts`; tests `free-text-fields.test.ts`, `edit-store.test.ts`, `frame-fields.test.ts`, `answer-fields-stored.test.ts`, `use-text-edits.test.ts`, `use-edit-drafts.test.ts`, `story-viewer-edits.test.ts`.
- Acceptance: `pnpm check` passes; the new cases fail on base; every viewer test of P4 to P6 passes unchanged. Preview before the commit (dev server of this worktree on port 3011, `.claude/launch.json` config `story-3011`): in the page, `localStorage.setItem('visual-story:text-edits:v1:frame-areas/fa-launch-review', JSON.stringify({ version: 1, edits: { 'elements/#audience/with/name': { from: 'Audience', to: 'Audience and partners in every region' } } }))` from the browser's devtools, reload, the player's section *Static-slide presets* → *Launch review* (its Frame areas story, not the kept v1): frame 2 shows the long name shrunk or cut by P6's rules, the switch shows `1 local text edit …`; *Stored* shows `Audience`; remove the item and reload: as before. No console errors. Stop the server.
- Commit: `feat(story): the player draws local text edits in the layout made here (TM P7.3)`
- Parallel: no

### [x] P7.4 The *Texts* part of the inspector

- Files:
  - `apps/story/src/components/TextEditPart.tsx` (create, under 180 lines): D6 (uses `useEditDrafts`, `frameFields`, `fieldGroups`, `faultsOf`).
  - `apps/story/src/components/StaleEditList.tsx` (create, under 60 lines): D6 item 7.
  - `apps/story/src/components/use-edit-timing.ts` (create, under 50 lines): D6.
  - `apps/story/src/components/FrameInspector.tsx` (change): `texts?: TextEditView`, rendered after the font picker (D6).
  - `apps/story/src/components/use-text-fit.ts` (change): `edition` in `TextFitAt` and the key (D6).
  - `apps/story/src/components/StoryViewer.tsx` (change): `useEditTiming`, `texts` for the inspector (`{ edits, faults: layout.measured.status === 'ready' || layout.measured.status === 'failed' ? layout.measured.faults : [], isMeasuredShown: layout.shown === 'measured', timing }`), `edition: edits.revision` for `useTextFit`, the check after an edit (D6). Under 360 lines; if it passes that, move the edit wiring (`useTextEdits`, `useEditTiming`, the check effect) into `use-viewer-edits.ts` returning `{ edits, timing }`.
- Tests:
  - `apps/story/src/components/__tests__/text-edit-part.test.ts` (create; node with `renderToStaticMarkup` for markup, jsdom with `render` and `fireEvent` for interaction; a `TextEditsState` built by hand with `vi.fn()` handlers and three fields: `title` text, `audience` name, a figure value 24):
    - markup: `0 local edits`, no `Discard all edits`; the note; one `fieldset` per group; a textarea per string field with `data-field` and the stored words, an `input[type=number]` with `24`; with `live` holding the title → `edited` and `Stored words` for it only; `count: 1` → `1 local edit` and the discard button; `isMeasuredShown: false` with edits → `The stored layout is shown: your edits are not in it.`; `notice` → `role="status"`; a fault `Picture "One": text cut off with "…": "audience--name" …` → listed in the `audience` group, not in `title`'s; no frame field → `No text of this frame can be edited here.`; `Every text of the story` checked (jsdom) → fields of other owners shown; timing `{ assemblyMs: 12.34, screenMs: 40.6 }` → `Last edit: laid out in 12.3 ms, on screen after 41 ms`, `{ 60, null }` → `… 60.0 ms, on screen after —` with `text-red-700`; `assemblyMs: null` → no `edit-timing`;
    - interaction (jsdom, fake timers): typing into the title's textarea shows the typed words at once and calls `setText` once, 200 ms later, with the last words; Enter calls it at once and does not insert a line; blur calls it at once; `Stored words` calls `reset`; with `count: 1`, `Discard all edits` → `Discard 1 edit?` (with `count: 3`: `Discard 3 edits?`), `Yes` calls `discardAll`, `No` restores the button;
    - stale (`StaleEditList`): one stale edit → summary `1 saved edit no longer matches the stored story`, the line `name: the stored words were "Audience", now "Readers"; yours: "Audience and partners"`, `Discard` calls `discardStale(key)`, `Discard all of them` calls `discardStale()`; `now: null` → `now gone`.
  - `apps/story/src/components/__tests__/use-edit-timing.test.ts` (create, jsdom, `renderHook`, a `frame` fake that queues callbacks, `now` returning 150): `appliedAt` null → both null and `frame` not called; revision 2, `appliedAt` 100, ready (`ms` 12) → `assemblyMs` 12, `screenMs` null until the queued frame runs, then 50; `isRefreshing` → `assemblyMs` null and no frame; a new revision → `screenMs` null until its frame runs; unmount before the frame → its cancel called.
  - `apps/story/src/components/__tests__/use-text-fit.test.ts` (change): with `layout: 'measured'`, a result checked at `edition: 1` is `current`; `rerender` with `edition: 2` → `current` null; back to 1 → shown again; with `layout: 'stored'` the edition does not matter.
  - `apps/story/src/components/__tests__/story-viewer-edits.test.ts` (change), new `describe('editing in the inspector (TM P7.4)')`, fake timers for `setTimeout` only after the measured layout is ready, the rail's second item clicked: the inspector holds `text-edits`; the `audience` group's textarea (`[data-field="elements/#audience/with/name"]`) shows `Audience`; type `Audience and partners`, advance 200 ms (in `act`) → `words('audience--name')` is the new words, `localStorage` holds the edit, `layout-edits` reads `1 local text edit: …`, `edit-timing` is shown; `Stored words` → `Audience` again and the item removed; a second viewer mounted after unmounting the first reads the saved edit (type, advance, unmount, mount); without `editKey` → no `text-edits`; after an edit, the *Text fit* summary line for *Measured here* appears without clicking *Check text fit* (`findByText`, jsdom: `0 texts`).
  - `text-fit-part.test.ts`, `story-viewer-layout.test.ts`, the other viewer tests: pass unchanged.
- Docs:
  - `docs/product-modules/story/text-and-fonts.md`, *Live text edits*: the *Texts* part (frame texts and *Every text of the story*, inputs, debounce 200 ms, Enter and leaving a field apply at once, `edited` and `Stored words`, *Discard all edits*, the stale list, notices), faults shown under their element and under the switch, the drift check run by itself after an edit, the timing line; *Code* table: `TextEditPart.tsx`, `StaleEditList.tsx`, `use-edit-timing.ts`; *Font picker* paragraph unchanged. *Drift check*: "after a text edit the inspector checks the frame by itself".
  - `AGENTS.md` feature map row: code `components/TextEditPart.tsx`, `StaleEditList.tsx`, `use-edit-timing.ts`; tests the new files.
- Acceptance: `pnpm check` passes; the new cases fail on base. **Preview before the commit** (dev server as in P7.3): section *Static-slide presets* → *Launch review*, frame 2, inspector open, *Texts*: change `audience`'s name to a longer one and watch the label shrink, then cut with "…" and its fault appear under `audience` and under the switch; the *Text fit* table updates by itself; `Stored words` brings it back. *Monthly planning board*: edit `title in picture p8` and the `title` text; the header changes in its pictures. Reload: the edits are back, with the badge. In Lora, type a Cyrillic word into a title: the layout with the edits stays drawn while the letters load (status `… · measuring new letters…`), then the new layout. Gallery, a v3 draft, *Play*: edit a text; another draft does not show it. Record the timing lines of five edits of the planning board in *Preview notes*. No console errors. Stop the server.
- Commit: `feat(story): edit the texts of a frame in the player's inspector (TM P7.4)`
- Parallel: no

### [x] P7.5 The edit timing run on `/lab/drift`

- Files:
  - `apps/story/src/lib/measure/edit-timing.ts` (create, under 110 lines): D8 pure part.
  - `apps/story/src/components/lab/drift/EditTimingRun.tsx` (create): D8.
  - `apps/story/src/components/lab/drift/EditTimingStory.tsx` (create): D8.
  - `apps/story/src/app/lab/drift/page.tsx` (change): D8.
- Tests:
  - `apps/story/src/lib/measure/__tests__/edit-timing.test.ts` (create, node; the fake measurer of `measured-layout.test.ts`: `lineWidth` 0.5 × size per character + room, rounded up; `wrap` through `wrapText`; the Launch review answer and project):
    - `timedFields` of 7 string fields and 1 number field, count 20 → 20 fields cycling over the 7 strings in order; of 30 string fields, count 20 → fields 0, 1, 3, 4, 6, … (`floor(i × 30 / 20)`); of 0 → `[]`;
    - `editedWords('A', 1)` → `'A and more'`, `('A', 2)` → `'A and more and more'`;
    - `timeEdits(source, stored, fake, 'inter', 'Launch review')` → `edits` 20, `fields` 7, `firstMs ≥ 0`, `medianMs ≤ maxMs`, `0 ≤ over ≤ 20`; with `performance.now` mocked to advance 60 ms per call → `firstMs` 60, `medianMs` 60, `maxMs` 60, `over` 20; with 40 ms → `over` 0;
    - an answer `{}` → throws `Launch review did not lay out here: …`;
    - `markdownEditTimes('lora', [row])` → starts `Font: Lora`, the header line of D8, the row with one decimal.
  - `apps/story/src/components/lab/drift/__tests__/edit-timing-run.test.ts` (create, node, `renderToStaticMarkup(createElement(EditTimingRun))`): `Not run yet`; a font select with twelve options; a `Time text edits` button; no `edit-timing-report`.
  - `drift-check.test.ts`, `drift-check-run.test.ts`: pass unchanged.
- Docs: `docs/product-modules/story/text-and-fonts.md`, *Drift check*: the button *Time text edits* (three stories, the first layout and 20 edits, the report's columns, the 50 ms target); *Code* table: `edit-timing.ts`, `EditTimingRun.tsx`, `EditTimingStory.tsx`. `AGENTS.md` feature map row: code and tests of this step.
- Acceptance: `pnpm check` passes; the new tests fail on base. Preview (dev server as in P7.3): `/lab/drift` → *Time text edits* in Inter ends with `Done` and a report of three rows; the drift *Run* still works. Numbers are recorded in P7.6. Stop the server.
- Commit: `feat(story): time the layout of a text edit on the drift page (TM P7.5)`
- Parallel: yes (with P7.3 and P7.4: disjoint files; needs P7.1's exports)

### [x] P7.6 Run it in the browser, record it, close the docs

- Run (dev server of this worktree on port 3011, config `story-3011`, the Browser pane visible), record in *Results*:
  1. `/lab/drift` → *Time text edits*, Inter: the whole report; then Lora. The browser (`navigator.userAgent`) and the date.
  2. The same once more in Inter after a reload (to see how much of the first layout is compiling the code).
  3. The player, *Monthly planning board*, inspector → *Texts*: five edits (the `title`, `title in picture p8`, three panel texts), each read from `edit-timing` (laid out, on screen); the same in *Launch review* (the `audience` name made long enough to shrink, then to be cut: name the fault shown) and *A place with a route* (a lane title).
  4. Reload: the edits are back; *Stored* shows the stored words; the stale case: in devtools change one saved edit's `from`, reload, the stale list shows it, *Discard* removes it; *Discard all edits*.
  5. Lora, a Cyrillic word typed into a title: the edited layout stays drawn while the letters load.
  6. The gallery's *Play* of two v3 drafts: an edit in one is not in the other.
- Files:
  - this phase file (change): *Results* (the reports, the hand timings, against D7's expectation of about 23 ms for the planning board), *Preview notes*, *Plan items for the lead* (every story over 50 ms, an *on screen* time far above the assembly, anything else found).
  - `docs/product-modules/story/text-and-fonts.md` (change): *Live text edits*: one paragraph with the result (date, browser, the three stories' median and largest per-edit times in Inter and Lora, the target) and a link to *Results*; US-TF-004 → `Done` ("done with P7: edits in the player's inspector, drawn in the layout made here, kept in this browser; an edit's layout takes … ms in the slowest reference story"); the module stays `InProgress` (P8).
  - `docs/product-modules/story/roadmap.md` (change): the TM row's "Done:" list gets "P7 live text edits in the player's inspector" and "next P8".
  - `AGENTS.md` (change): the feature map row *Story text and fonts* gets "live text edits (P7)" in its first column's description if it lists the phases; status stays `InProgress`.
- Tests: none new; `pnpm check` passes.
- Acceptance: the results are recorded with numbers; each finding is fixed in a commit of this step (named in *Results*) or listed under *Plan items for the lead*.
- Commit: `docs(story): live text edits, results (TM P7.6)`
- Parallel: no

## Results

**P7.6** (2026-12-19; dev server of this worktree, `pnpm exec next dev --port 3011`, on `eadb2ac`; the built-in browser, `navigator.userAgent` `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/19.39161.1 Chrome/156.0.8078.129 Safari/537.36 MSIX`). **The Browser pane could not be shown**: this run had no window of its own (`show_pane` left the view alone, `tabs_context` reported the pane hidden) and Claude in Chrome was not connected. `document.visibilityState` was `visible`, but `requestAnimationFrame` fired once a second (callbacks 1002, 2006, 3010, 4014 ms after the start; on `/lab/drift` none in 3 s until a screenshot forced a frame). Timers ran normally. Times that wait for a frame are therefore not times on screen (see *The on-screen time* below); the assembly times and the main-thread work are not affected.

### `/lab/drift` → *Time text edits*

Inter, the first run after the server started (the page's first load):

```
Font: Inter

| Story | Text fields | Edits | First layout ms | Median ms | Max ms | Over 50 ms |
|---|---|---|---|---|---|---|
| Monthly planning board | 22 | 20 | 58.4 | 13.5 | 28.5 | 0 |
| A place with a route | 17 | 20 | 27.1 | 5.9 | 8.8 | 0 |
| Launch review | 7 | 20 | 9.5 | 2.5 | 6.4 | 0 |
```

Lora, on the same page right after:

```
Font: Lora

| Story | Text fields | Edits | First layout ms | Median ms | Max ms | Over 50 ms |
|---|---|---|---|---|---|---|
| Monthly planning board | 22 | 20 | 25.4 | 12.6 | 23.2 | 0 |
| A place with a route | 17 | 20 | 15.8 | 5.4 | 7.3 | 0 |
| Launch review | 7 | 20 | 5.9 | 2.3 | 5.9 | 0 |
```

Inter again after a reload:

```
Font: Inter

| Story | Text fields | Edits | First layout ms | Median ms | Max ms | Over 50 ms |
|---|---|---|---|---|---|---|
| Monthly planning board | 22 | 20 | 44.5 | 12.8 | 27.5 | 0 |
| A place with a route | 17 | 20 | 22.5 | 6.4 | 9.7 | 0 |
| Launch review | 7 | 20 | 9.3 | 3.5 | 7.7 | 0 |
```

- **Target met:** median and largest per-edit assembly under 50 ms for the three stories in Inter and Lora; no edit over 50 ms. The slowest story, *Monthly planning board*, has a median of 12.6 to 13.5 ms and a largest of 23.2 to 28.5 ms, about half of D7's expected 23 ms per edit.
- **The first layout** is the edit-free assembly with a new measurer (empty width cache). In Inter it took 58.4 ms on the dev server's first load of the page, 44.5 ms after a reload, and 25.4 ms (Lora) when the page's code was already warm. About 14 ms of the first run is the server's first compile and load. Another 19 ms or so is code that runs for the first time after a page load. The rest is the empty cache. Edits are not affected: they keep the measurer.

### Hand edits in the player (Inter, the inspector's *Texts* part, values set through the textarea's `input` event as typing does)

- **Monthly planning board, frame 8 (*November*), 10 edits:** `title` 20.8 ms, `title in picture p8` 16.6, the three lane labels 14.0, 13.8, 15.8, `portal`'s label made long ("Customer portal ½ for every partner team": cut with "…" in 11 pictures, 11 checks) 42.0, `dark-mode` 15.0, `partner-reports` 15.9, `checkout` 14.4, `dashboard` 20.2. **Median 15.9 ms, largest 42.0 ms**, none over 50 ms. Three more (`privacy`, `dashboard`, `checkout`): 25.9, 16.5, 17.2 ms. P7.4's single 53.5 ms was the same kind of edit (the `portal` label made long, which cuts it in 11 pictures and adds 11 faults) early after a page load. Repeated warm, the case costs 42.0 ms. It is the slowest edit seen, still under the target.
- **Launch review, frame 2 (*Audience*):** `audience`'s name, 9 edits: 10.1, 9.1, 6.8, 3.8, 3.1, 5.5, 4.1, 2.4, 2.5 ms. "Audience and partners" shrinks the label (drawn at 43.3 px). The checks then name it in every picture where it is too small: `Picture "Audience": labels in panels too small to read: "audience--name" (46)…`, and `compact panels too small for their icons: "audience" (55)…`. "Audience and partners in every region of the world" (6.6 ms) is also cut: `Picture "Three parts": text cut off with "…": "audience--name" (938) (the width it needs at its height)…`, 7 checks. Each fault is listed under the `audience` group and under the switch.
- **A place with a route, frame 5:** the lane title `hall` ("Ground floor" → "Ground floor and its old wing", and back): 10.0 and 9.2 ms.
- **Gallery** (*A place with a route*, GAL-CIN-01): in *Play* of *v3, Opus 5.5 (agent)* the title "Warehouse Basel" → "Warehouse Basel, one order" (14.4 ms). It is drawn, the badge shows `1 local text edit`, and the edit is saved under `gallery/GAL-CIN-01/v3-opus`. *Play* of *v3, by hand* of the same pattern then shows `0 local edits` and no badge.

### The on-screen time, and where it goes

The inspector's *on screen after* read 300 to 905 ms in this run, as it did in P7.4 and P7.5 (465 to 1057 ms). It measures from the applied edit (after the debounce) to the first animation frame. In the hidden pane that frame comes once a second, so the figure is the wait for the next 1 Hz frame, not the work. The work was split by a temporary probe in the page (not committed). The probe set the field's value through the `input` event, tracked main-thread tasks with a `setTimeout(0)` chain and a `longtask` observer, and timed the stage's, the rail's and the *Text fit* table's DOM changes with `MutationObserver`. It read each component's `actualDuration` through React's DevTools hook (`onCommitFiberRoot`; React's dev build records it):

| From the last keystroke | Launch review | Monthly planning board |
|---|---|---|
| Debounce (`EDIT_DEBOUNCE_MS`; not in *on screen after*) | 200 ms (timer at 200 to 205) | 200 ms (timer at 201 to 205) |
| One task: assembly (in `useMeasuredProject`'s memo) + React render + commit | 37 to 50 ms | 111 to 157 ms |
| of which assembly | 2.4 to 10.1 ms | 14 to 26 ms |
| of which React render of `StoryViewer` (assembly included) | 31 to 36 ms | 99 to 133 ms |
| · key-frame rail (one small stage per key frame) | 8 to 10 ms (4 frames) | 41 to 57 ms (12 frames, 3.5 to 6 ms each) |
| · inspector (`FrameInspector`, *Texts* part 0.7 to 2.5 ms of it) | 14 to 16 ms | 19 to 23 ms |
| · main stage | 2.6 ms | 4 to 6 ms |
| · rest of the viewer (switch, strip, captions, hooks) | about 5 ms | about 15 to 20 ms |
| DOM committed, after the applied edit | 37 to 49 ms | 103 to 150 ms |
| Drift check by itself: `isChecking` commit, then `fonts.ready` and two frames (here the 50 ms timer fallback each), DOM read 12 to 25 ms, result commit 8 to 16 ms | done 160 to 180 ms after the edit | done 230 to 280 ms after the edit |
| Paint | the next animation frame (in this pane up to 1 s; in a shown window at most one frame, about 16 ms) | same |
| After the paint: `useEditTiming`'s `setScreen` re-renders the viewer | 19 to 20 ms (inspector 15 to 17) | 35 to 56 ms (inspector 29 to 47) |

So, in a shown window, an edit should be on screen about 40 to 65 ms after it is applied in *Launch review* and about 110 to 165 ms in *Monthly planning board*. With the 200 ms debounce, that is about 240 to 265 ms and 310 to 365 ms after the last keystroke. This is an estimate from the work measured: the window could not be shown, so it is not a reading of *on screen after*. Most of the cost is React's dev-build drawing, not the assembly. For the planning board, the rail is about half of the render and the assembly about a fifth. The inspector re-renders 3 to 4 times per edit: the edit, the check starting, the check's result, and the screen time.

### Reload, stale, discard (step 4)

After a reload, the planning board's edits are back: `10 local text edits: only in Measured here; the story's files are unchanged`, the fields show the edited words, and the stage draws `title` "Team board · October 2026" and `title--text-2` "Team board · November 2026". *Stored* draws "Team board · October", "Team board · November" and "Customer portal ½". For the stale case, one saved edit's `from` was set to "Dark theme" in `localStorage` and the page reloaded. The stale list then shows `1 saved edit no longer matches the stored story`, with the line `label: the stored words were "Dark theme", now "Dark mode"; yours: "Dark mode everywhere"`. The edit is not applied (the field shows "Dark mode"). *Discard* removes it (10 edits left). *Discard all edits* asks (*Yes* / *No*); *Yes* clears the part (`0 local edits`), the badge and the `localStorage` item.

### New letters (step 5)

Lora, *Launch review*, frame 2, the title set to "Обзор запуска". The status line went from `Measured here in Lora: … 11.5 ms, 7 checks` to the same line ending ` · measuring new letters…`, 239 ms after the input. The layout with the earlier edit stayed drawn (the old title, the 7 checks of the long `audience` name), not the stored layout. At 288 ms the new layout was drawn: `… 6.2 ms, 7 checks`, with the Cyrillic title on the stage.

### The hydration warning P7.4 saw

On the default story (`editKey` undefined), the font picker's `useId` ids sometimes differ between the server and the client: `htmlFor`/`id` `_R_1kuinelb_` on the client against `_R_6jqinelb_` from the server, in `FontPicker` under `FrameInspector`.

- This branch (port 3011): 1 load of 6. It was the first load of `/` in the first tab, which had opened `/lab/drift` first. There was none in 3 loads in a fresh tab and none on a reload of the first tab.
- `origin/dev` (`4990b1f`, before P7; a scratch worktree on port 3012, removed afterwards): 1 load of 3. It was the second load in a tab, with the same ids and the same component path; `StoryViewer` there has no `editKey` prop.

**It predates P7.** It is intermittent, and the mismatch sits above the font picker: the `_R_…` prefix differs, so the tree's shape differs. That is not P7's code.

### Against D7

D7 expected about 23 ms per edit of the planning board in the dev server. The measured median is 12.6 to 13.5 ms on `/lab/drift` and 15.9 ms by hand, and the largest 42.0 ms, the long label cut in 11 pictures. Main-thread assembly, a warm measurer and the 200 ms debounce hold the target. The fallback (checks in a second pass) is not needed.

### P7.fix: the cost of drawing an edit, in a shown window

2026-12-19, dev server of this worktree (`pnpm exec next dev --port 3011`, on the P7.fix changes), the built-in browser **shown** beside the conversation (`tabs_context`: "The Browser pane is currently displayed"), same `navigator.userAgent` as P7.6. `requestAnimationFrame` checked first: 229 frames in 1 s, a median of 4.2 ms between frames (a 240 Hz display, faster than the 60 Hz asked for; frames are no longer the 1 Hz of the hidden pane). Each edit set through the textarea's `input` event, as typing does; times from the applied edit (the debounce of 200 ms, not counted), read with `MutationObserver` on the stage, the inspector and the rail, a `longtask` observer, and a frame then a task after the stage changed (*painted*). React's per-component `actualDuration` was not read this time (no DevTools hook in the page); the render time is what is left of the commit after the assembly.

| From the applied edit | Before (68465f8, P7.6, hidden pane) | After, *Launch review* frame 2 (5 edits) | After, *Monthly planning board* frame 8 (5 edits) |
|---|---|---|---|
| Assembly (*laid out in*) | 2.4 to 10.1 ms / 14 to 26 ms | 3.6 to 9.6 ms | 16.4 to 32.0 ms |
| New DOM of the stage and the inspector (assembly + React render + commit; one task, `longtask` 50 to 58 ms on the board) | 37 to 49 ms / 103 to 150 ms | 15.9 to 27.2 ms | 48.4 to 64.6 ms |
| · of which React render and commit (DOM time − assembly) | 31 to 36 ms / 99 to 133 ms (rail 41 to 57 ms of it) | about 12 to 18 ms | about 32 to 43 ms |
| On screen (*on screen after*; a frame then a task) | estimated 40 to 65 ms / 110 to 165 ms (not readable in the hidden pane) | 30 to 48 ms (probe: 31.7 to 56.3 ms) | 67 to 86 ms (probe: 70 to 93 ms) |
| Rail stills (a deferred render, after the paint) | in the same task, before the paint | new DOM at 43.7 to 75.8 ms | new DOM at 134 to 162 ms |
| Re-render after the paint for the screen time | 19 to 20 ms / 35 to 56 ms, whole viewer | only the timing line | only the timing line |

Edits: *Launch review* `title`, `audience`'s name ("Audience and partners"), `message`, `ask`, `audience-note`'s words; *Monthly planning board* `title`, `title in picture p8`, the `Planned` lane label, `dark-mode`, `checkout`. No console errors. The edits were cleared from `localStorage` afterwards, the tab closed and the server stopped.

So the planning board's edit is on screen about 70 to 90 ms after it is applied (about 270 to 290 ms after the last keystroke, with the debounce), against the 110 to 165 ms estimated before; the rail follows about 50 to 70 ms later, without holding the picture back.

## Plan items for the lead

1. **The on-screen time: React's drawing, not the assembly; not confirmed in a shown window.** The 465 to 1057 ms of P7.4 and P7.5, and the 300 to 905 ms here, are the hidden pane's 1 Hz animation frame, as *Results* shows. The work up to the commit is 37 to 50 ms (*Launch review*) and 111 to 157 ms (*Monthly planning board*) after the debounce. That gives an estimated 310 to 365 ms from the last keystroke for the planning board, close to the 300 ms mark. A run in a shown window is still owed: open the session in a window, or connect Claude in Chrome, and read *on screen after* for a few planning-board edits. Proposed fix if it stays near or over 300 ms:
   - memoise the key-frame rail's stills (`React.memo` per frame, compared on that frame's boxes and the font), so an edit that leaves a frame unchanged does not redraw it (41 to 57 ms of the planning board's 99 to 133 ms render);
   - memoise the inspector's parts other than *Texts*. `FrameInspector` re-renders 3 to 4 times per edit, at 15 to 47 ms each;
   - keep the screen time's state in the timing line, not in `StoryViewer`, so recording it does not re-render the viewer after the paint (35 to 56 ms on the planning board).
2. **No edit over 50 ms** in this run (20 timed edits per story and font, 13 + 10 + 2 by hand, plus 1 in the gallery). The slowest is a label made long enough to be cut in 11 pictures (42.0 ms warm; 53.5 ms once in P7.4 early after a load). No action, unless P7.4's cold case should count: then it is D7's designed fallback (checks in a second pass).
3. **The hydration mismatch of the font picker's `useId` predates P7** (also on `origin/dev`, 1 load in 3). It is a separate fix outside this plan: find which client component above `FontPicker` renders a different tree on the server.
4. **For triage (P6's rules):** in *Launch review*, the name "Audience and partners" shrinks the label to 43.3 px drawn. The checks then report it `too small to read` (46 as seen, 24 with a longer name) and the compact panel `too small for their icons` (55, then 28). P6's "never below readable" ruling suggests a label should stop shrinking at 56 as seen and be cut instead. Here the panel itself seems to get smaller with a longer name, so the floor may not be the cause. Not investigated in this step.
5. **Measuring in the built-in browser:** a hidden pane runs animation frames once a second while `document.visibilityState` says `visible`. Any frame-based number taken there (*on screen after*, the drift check's waits) measures the pane, not the app.

## Preview notes

**P7.3 and P7.4** (dev server of this worktree, `pnpm exec next dev --port 3011`, 2026-12-19, built-in browser; the browser fonts load, the dev server compiles on demand):

- Launch review (Frame areas story, v3 by hand), `audience`'s name saved as "Audience and partners in every region" before a reload: frame 2 shows the label shrunk and cut with "…", the switch shows `1 local text edit: only in Measured here; the story's files are unchanged` and 7 checks; *Stored* shows `Audience`; with the item removed and a reload it is as before.
- Typing in the inspector (real keystrokes): the picture reflows after the debounce; the badge, the status line and the group's faults update; *Stored words* removes the edit and the item; Enter applies at once; a reload keeps the edit (the part shows it as `edited`); *Discard all edits* → `Discard 1 edit?` → *Yes* clears the story and the item. Timing lines: 18.7 ms laid out, 941 ms on screen (first edit); 5.9 ms and 465 ms.
- *Monthly planning board*, frame 8 (12 key frames): the part lists 11 fields in 10 groups (`title`, `title in picture p8`, three lane labels, six panel labels). Three edits (title in picture p8, `title`, a panel label made long): 33.4 ms, then 53.5 ms (11 checks; the portal label is cut with "…" in 11 pictures, listed under `portal`), on screen after 916, 524 ms. In Lora, a Cyrillic title: 28.4 ms laid out, 797 ms on screen; the status never fell back to the stored layout.
- Gallery, *Goal stays visible*, draft *v3, GPT-6.2 Sol*, *Play*: the inline figure `tree-target` of panel `goal` is listed on every frame (the part has the fields `…#goal/content/children/#tree-target/content/label` and `…/value` under the `goal` group): the carry-over of P7.2 needs no fix, the panel id is always among the shown ids; a test pins it. An edit of its label is drawn, with the key `gallery/GAL-UC-08/v3-sol`; the same pattern's *v3, by hand* in *Play* shows no badge.
**P7.5** (`/lab/drift`, Inter, dev server, 2026-12-19, built-in browser, one run): *Time text edits* ended with `Done`; first layout / median / largest per edit / over 50 ms: Monthly planning board (22 fields) 44.3 / 12.4 / 26.7 / 0; A place with a route (17) 24.9 / 6.0 / 9.3 / 0; Launch review (7) 8.3 / 2.6 / 7.5 / 0. The drift *Run* still works (twelve stories, `Done`). No console errors. (P7.6 records the full set: Lora, a run after a reload.)
- No console errors in a fresh tab. The default story logged a hydration mismatch of the font picker's `useId` ids once in the first tab (its `editKey` is undefined there); it did not appear in a fresh tab.

## Risks and edge cases

- **Drawing, not assembly, may be the slow part.** The viewer redraws the stage, the key-frame rail (one small stage per key frame: 13 for the planning board) and the inspector after every applied edit. The *on screen* time measures it; P7 does not optimise it. If it is far above the assembly, it is a plan item (memoising the rail's stills is the likely next step).
- **The first edit after a load is slower** than the rest: the measurer's cache and the compiled code are cold. The timing run reports the first layout apart.
- **Letters of a script not loaded yet.** The last measured layout stays drawn (D5) until the faces load; after a failed load the fallback font is what is drawn, and the measurer measures it. P3's nit is covered for edits.
- **Edits only in the layout made here.** *Stored*, the gallery's stills, the judge, the model's checks on the server and `/lab/drift`'s drift run never see them. The switch's badge and the *Texts* part say so.
- **`localStorage` per origin and browser.** Another port, browser or profile has its own edits; private modes may refuse storage (the notice says so, the edits stay for the page's life); a full storage refuses the write the same way. About 200 KB at most per story.
- **Stale by value, not by position.** An edit applies only while its field holds the words it was made on; a regenerated draft that renames an element makes its edits stale (field gone). Two different fields that had the same words are told apart by their keys.
- **A picture's `texts` and versions.** An edit that makes a picture's new words equal to the element's own words (or to another picture's) merges their versions (`<id>--text-<n>` numbering changes); the assembly handles it, and the *Texts* part finds the fields by their answer element, not by engine ids.
- **A template's own words** change every element that uses the template at once; the group title says which elements.
- **Hydration.** Edits are read after mount, so the server markup and the first render are the stored layout, as before; the layout made here follows once the fonts are loaded, with the edits.
- **Security.** Saved edits are validated with Zod on read and drawn as React text (never as HTML); they hold only the author's words and the field keys.
- **Long functions.** `StoryViewer`'s function is over 50 lines on base (P4); P7 adds the edit wiring to it, or to `use-viewer-edits.ts` past 360 lines (P7.4).

## Deviations from the master plan

All approved by the product owner on 2026-12-19 (editing in the player's inspector, not the Script lab).

1. **Editing is in the player's inspector, not in the Script lab, and not on the stage.** The master plan says "in the lab"; the Script lab compiles story scripts on the estimate (older verbs, out of this plan's scope, ADR-009) and holds no v3 answer, while the measured layout, the switch and the inspector are in `StoryViewer` (the player's *Frame areas* stories and the gallery's v3 versions in *Play*), which is where a story is laid out here. The stage is left alone: its clicks drive menus, and typing into a box under a camera is the editor's work (M5). The phase is named "Live text edits" (the master plan: "Live text edits in the lab"); US-TF-004 is reworded to "In the player's inspector …".
2. **Six steps instead of two.** Master P7.1 is P7.1 (story-core: the text fields of an answer), P7.2 (storage and hooks), P7.3 (the viewer draws the edits) and P7.4 (the *Texts* part, with the preview). Master P7.2 (time an edit) is the live timing line of P7.4, the timing run of P7.5 on `/lab/drift`, and the browser run of P7.6 (three stories, Inter and Lora).
3. **story-core gets an API**: `answerTextFields` and `withTextEdits` (`free/text-fields.ts`), pure and additive; no layout or check changes. The answer's format (templates, presets, the title morph) is the engine's, so its list of text fields belongs there.
4. **Edits are drawn only in *Measured here*;** *Stored* stays the stored file, and the switch shows a badge while there are edits.
5. **Not editable:** speech and captions, snapshot and scene titles, the story's title, words inside drawings, a figure's per-picture count value (D1).
6. **Undo** is per field (*Stored words*) and for all (*Discard all edits*); no history (D9).
7. **Stale edits** are kept apart by their `from` value and never applied; the author discards them.
8. **`useLayoutChoice` keeps the last measured layout while new letters load** (`isRefreshing`), so an edit with a new script never flashes the stored layout; it also covers P3's noted nit.
9. **The drift check runs by itself after an edit** (on a paused still), and its results are kept per edit (`edition` in `useTextFit`'s key).
10. **The cost is handled on the main thread** (memoised assembly, warm measurer, 200 ms debounce, drafts local to the part), from the base measurement in D7; splitting the checks from the layout is the designed fallback if the run misses 50 ms, not built in P7.

## Review

<!-- per round: findings (blocking, nit, plan), what was fixed, fix commit -->

### Round 1

- **Blocking:** none.
- **Plan item Q1, the cost of drawing an edit (product owner: fix now in P7): fixed.** The rail draws its stills from a deferred project (`useDeferredValue`), after the stage and the inspector, and its pick handler is kept in a ref, so the memoised stills do not redraw in the edit's own commit. `FrameInspector` keeps the font picker, the *Texts* part and the *Text fit* part, and draws the rest in a memoised `FrameDetails({ project, snapshotId, origin })`; the compiled boxes are built only while *As compiled* is open. `JsonTree` draws a node's children only while its `<details>` is open. The screen time lives in `EditTimingLine` inside the *Texts* part and is taken after the paint (a frame, then a task: N2). Render-count tests (`story-viewer-renders.test.ts`: `Stage` and `frameLayout` counted, commits marked by a `Profiler`) fail on 68465f8 (the rail drawn in the edit's commit; the details drawn 4 times per edit) and pass now. Measured in a shown window: *Results*, *P7.fix*. Not done: comparing each still by a per-frame fingerprint (what a still draws depends on every element and state the stage reads at its time; a safe fingerprint is not simple). One consequence: the *Text fit* part now comes right after the *Texts* part, above the frame's origin and layout (it was between the areas and the engine kinds), since `FrameDetails` holds the rest in one piece.
- **Plan item Q2, compact panel labels below readable: waiting on the product owner.** Not touched.
- **Nits (11):**
  1. N1: not in the fix brief on its own (handed over with Q1 and the shown-window run); no separate change.
  2. N2: the screen time is recorded after the paint, `requestAnimationFrame` then `setTimeout(…, 0)`; tested with a stubbed frame and fake timers.
  3. N3: *laid out in* is shown only while *Measured here* is drawn and the measured layout changed since the change (not for a change that leaves the answer as it was, not while new letters load); the manual *Check text fit* is disabled while new letters load.
  4. N4: `splitEdits` makes an edit stale when its `to` is refused by `parsedEdit` (tested with `""` in a picture's `texts` and `{{x}}` in a template's words).
  5. N5: the drift page's edit timing run keeps its font in `run` (the report and the timed stories use it, not the picker's current value).
  6. N6: `useTextEdits` uses a pure reducer `nextEdits` in `edit-store.ts` (tested); `EditTimingRun` has a `FontSelect`; `TextEditPart` has `DiscardAll`; each function is under 50 lines.
  7. N7: a picture field is listed from its picture until the next `texts` of the same text, in the answer's written order (`answerSnapshotIds`); the planning board's frames p8 to p12 list `title in picture p8` (tested on the stored answer).
  8. N8: number inputs apply on Enter too, through one handler that returns early while `isComposing`.
  9. N9: `nodeUses` does not follow `use` when the node has its own `content` (tested).
  10. N10: the stale-edit test waits for *Measured here*; the second `performance.now` spy in `edit-timing.test.ts` is restored; a new test types an edit and switches story at once: the edit is saved.
  11. N11: the textarea's long-text limit and rows are named constants.
- **Checks:** `pnpm check` passes; the golden test unchanged; no stored file changed; nothing sent over the network.
- **Fix commit:** `fix(story): P7 review findings (TM P7.fix)`.
