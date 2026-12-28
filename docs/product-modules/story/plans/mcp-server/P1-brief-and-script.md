# P1 — Server on the dev machine: brief and script

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

After this phase a person can connect Claude Code to `http://localhost:3001/api/mcp` and make a storyboard: name, brief, scenes. The studio shows the same storyboard. Making pictures follows in P2, notes and approvals in P3, the hosted log-in in P4.

Follow these:

- [ADR-027](../../../../technical-architecture/adr-027-mcp-server.md) and the spec [mcp-server.md](../../mcp-server.md): tool names, fields, limits and error sentences come from the spec. Where this file adds something, see *Deviations*.
- `AGENTS.md` of the repository (coding standards, testing, *Before you finish*), and `apps/web/src/app/api/AGENTS.md` for the general rules of API routes.
- [ADR-023](../../../../technical-architecture/adr-023-hosted-stories.md): the workspace never comes from a request. `storyStore()` chooses files or database; tools do not know which.
- ADR-016 and ADR-017: in the code a variant is an `edition`. The words of the scenes, the goal and the name belong to all variants; format and scene layouts to one; the look to all that have none of their own. `withEditionEdit` in `lib/story-editions.ts` already does this.
- ADR-021: nothing in this phase calls a paid service, so `usage/__tests__/paid-calls.test.ts` and `app/api/__tests__/paid-routes.ts` stay as they are.

All paths below are relative to `apps/story/src/` unless they start with `docs/`, `apps/` or `packages/`.

## Design

### Packages (checked in the type definitions of the published packages)

`mcp-handler` 2.6.0 with `@modelcontextprotocol/server` 2.6.0; for tests `@modelcontextprotocol/client` 2.6.0. All need Node 20. What the steps use:

- `createMcpHandler(register: (server: McpServer) => void, options): (request: Request) => Promise<Response>` from `mcp-handler`. `options.serverInfo` is `{ name, version }`, `options.instructions` a string. It makes a new server for each request, so nothing is kept between requests. GET and DELETE answer 405.
- `server.registerTool(name, { title, description, inputSchema, annotations }, handler)` from `@modelcontextprotocol/server`. `inputSchema` is a zod object. `annotations` is `{ readOnlyHint, destructiveHint, idempotentHint, openWorldHint }`, all optional.
- The package checks the input with `inputSchema` before the handler runs. A fault becomes a tool answer with `isError: true` and the text `Input validation error: Invalid arguments for tool <name>: <path>: <zod message>`. So the zod messages are what the model reads.
- **The text of an error that a handler throws is sent to the client.** So the handler of every tool must catch, see `runStudioTool`.
- The handler gets the request in `context.http?.req` (web `Request`).
- `hostHeaderValidationResponse(request, localhostAllowedHostnames())` and `originValidationResponse(request, localhostAllowedOrigins())` give a 403 answer or `undefined`. They compare host names without the port. A request without `Origin` passes, since harnesses send none; the value `null` is refused.

### Files

```
app/api/mcp/route.ts                 GET and POST
lib/server/mcp/request-guard.ts      who may ask at all
lib/server/mcp/server.ts             name, instructions, list of tools
lib/server/mcp/tool.ts               form of a tool, errors in words
lib/server/mcp/fields.ts             storyboardId, editionId
lib/server/mcp/open-storyboard.ts    reads and changes one variant for a tool
lib/server/mcp/answers.ts            the short forms that tools answer with
lib/server/mcp/scene-page.ts         states of scenes, scenes in pages
lib/server/mcp/brief-change.ts       fields of a brief, and the settings with them (pure)
lib/server/mcp/script-change.ts      fields of a scene, and the scene list with changes (pure)
lib/server/mcp/option-tools.ts       list_options
lib/server/mcp/storyboard-tools.ts   list_storyboards, get_storyboard
lib/server/mcp/scene-tools.ts        add_scenes, update_scene, delete_scenes
lib/server/mcp/brief-tools.ts        create_storyboard, set_brief
lib/server/mcp/__tests__/mcp-client.ts   test helper: a real MCP client on the route
```

### Form of a tool (`tool.ts`)

```ts
/** A fault in words the model can act on; its message is what the tool answers. */
export class ToolError extends Error {}

export interface ToolContext {
  /** Address of the app, `http://localhost:3001`; '' when not known: links are then paths. */
  origin: string;
}

interface ToolDefinition<Input extends z.ZodObject> {
  name: string;
  title: string;
  description: string;
  /** `change`: refused for a guest of the workspace; `read`: gets `readOnlyHint`. */
  access: 'read' | 'change';
  isDestructive?: boolean;
  input: Input;
  run(args: z.output<Input>, context: ToolContext): Promise<object>;
}

/** The same with the input type hidden, so that tools of different inputs stand in one list. */
export interface StudioTool {
  name: string;
  title: string;
  description: string;
  access: 'read' | 'change';
  isDestructive: boolean;
  input: z.ZodObject;
  run(args: unknown, context: ToolContext): Promise<object>;
}

export function studioTool<Input extends z.ZodObject>(definition: ToolDefinition<Input>): StudioTool;
export function runStudioTool(tool: StudioTool, args: unknown, context: ToolContext): Promise<CallToolResult>;
export function registerStudioTool(server: McpServer, tool: StudioTool): void;
```

- `studioTool` makes `run` as `(args, context) => definition.run(definition.input.parse(args), context)`. This form was type-checked against the packages.
- `runStudioTool` asks `refusedStudio(tool.access)` from `@/lib/server/story-store` first. A refusal becomes `isError` with the `error` sentence of its JSON. Then it runs the tool. The answer is one text block with `JSON.stringify(result)`: no `structuredContent` and no `outputSchema`, because some harnesses would show the answer twice.
- Errors: the message of a `ToolError` or `EditionError` is answered. Any other error is written with `console.error('mcp: <tool name> failed', error)`, and the answer is "The storyboard could not be read." (`read`) or "The storyboard could not be saved." (`change`).
- Annotations: `readOnlyHint: access === 'read'`, `destructiveHint: isDestructive`, `openWorldHint: false`.
- `origin` is `new URL(request.url).origin` of `context.http?.req`.
- The tools check `refusedStudio` although the route refuses everybody while a log-in is required. P4 opens the route and relies on it.

### Request guard (`request-guard.ts`)

```ts
/** The answer that refuses a request to the MCP endpoint, or null. Until P4 nobody gets in where a log-in is required. */
export function refusedMcpRequest(request: Request): Response | null;
```

With `loginRequired()`: 401 with `NEEDS_ACCOUNT` as JSON, also for a browser with a session cookie, and without a `WWW-Authenticate` header. Else the host check, then the origin check, then null. `proxy.ts` and `lib/auth/access.ts` are not changed.

### Several variants (`open-storyboard.ts`)

```ts
/** The variant a tool works on. Throws a `ToolError` without a storyboard, and without `editionId` when there are several. */
export async function openForTool(storyboardId: string, editionId?: string): Promise<EditionView>;
/** Saves what `change` gives back and answers with the document after it. */
export async function editForTool(storyboardId: string, editionId: string | undefined, change: (doc: StoryboardDoc) => Partial<StoryboardEdit>): Promise<StoryboardDoc>;
```

- `openForTool` calls `openEdition`. Null: `ToolError('No such storyboard.')`. An unknown variant throws the `EditionError` "No such variant." by itself. When `editionId` is missing and `view.editions.length > 1` (archived ones counted): `This storyboard has several variants. Give editionId: e1 "Original" (16:9), e2 "Vertical" (9:16, archived).`
- `editForTool` calls `openForTool` first, then `editStoryboard(storyboardId, change, new Date(), view.editionId)`. Ids of variants are never used again and variants are never deleted, so the id stays right between the two.

### Saving one field (`storyboards.ts`)

```ts
/**
 * Changes only what `change` gives back, made from the document as it is when its turn comes, so a change of one field never
 * writes back old values of the others. `change` is pure: it runs again when another server was faster. What it throws comes out, and nothing is saved.
 */
export function editStoryboard(id: string, change: (doc: StoryboardDoc) => Partial<StoryboardEdit>, now?: Date, editionId?: string): Promise<UpdateResult>;

export async function createStoryboard(name: string, now?: Date, random?: () => string, content?: Partial<Pick<StoryboardDoc, 'settings' | 'scenes'>>): Promise<StoryboardDoc>;
```

`updateStoryboard` and `editStoryboard` share one private function that runs in the queue: `saveEdit(id, saveOf: (doc: StoryboardDoc) => StoryboardSave, now, editionId)`. `updateStoryboard` passes `() => edit`; `editStoryboard` passes `(doc) => ({ name, settings, scenes, notes, approvals, ...change(doc) })` with the five fields of `doc`. It leaves out `textEdits`, `knownVersionId` and `hasOwnLook` unless `change` gives `textEdits`: the stored text edits then stay, and the look is written where it belongs.

### Answers (`answers.ts`)

```ts
export interface BriefAnswer {
  name: string;
  goal: StoryGoal;
  style: PresetChoice<StylePresetId>;
  pace: PresetChoice<PacePresetId>;
  colours: ThemeChoice;
  font: FontId;
  format: { shape: StoryShape; layout: Staging };
}
/** A scene without its texts. */
export interface SceneLine {
  id: string;
  position: number;
  title: string;
  words: number;
  /** Estimated speaking time, whole seconds. */
  seconds: number;
  /** Only when the scene has a layout of its own; never with a share. */
  layout?: Staging;
  /** Why no pictures could be made from its words; left out when there is nothing. */
  warnings?: string[];
}
export function briefAnswer(doc: Pick<StoryboardDoc, 'name' | 'settings'>): BriefAnswer;
export function sceneLine(scene: StoryboardScene, index: number): SceneLine;
export function studioLink(origin: string, storyboardId: string, step: StudioStep, editionId?: string): string;
```

- `sceneLine` uses `sceneStats` and `sceneProblems` from `lib/storyboard-scenes.ts`. The layout is `withRoomOf(staging, { kind: 'content' })` from `lib/story-format.ts`, which drops a stored share.
- `studioLink` is `origin + studioUrl(...)` from `components/create/studio-steps.ts`. The variant is in the link only when the call named one.
- Full texts of scenes are only in `get_storyboard`. `add_scenes`, `update_scene`, `delete_scenes` and `create_storyboard` answer with `SceneLine`s.

### Fields

`fields.ts`: `storyboardId = z.string().regex(STORYBOARD_ID, 'Not a storyboard id. Take it from list_storyboards or create_storyboard.')`, `editionId = z.string().regex(EDITION_ID, 'Not a variant id, like e1.').optional()`, `sceneId = z.string().regex(SCENE_ID, 'Not a scene id. Take it from get_storyboard.')`, each with a `.describe(...)`. Every input is a `z.strictObject`, so a misspelt field is named. Every field has a one-line `.describe` with the words of the spec.

### Dates and ids

Tools take the time as `new Date()` where they call the store. Scene ids come from `newSceneId` with the ids that are taken.

## Steps

### [x] P1.1 Endpoint, form of a tool, `list_options`
- Files:
  - `apps/story/package.json`, `pnpm-lock.yaml` (change): `pnpm --filter @visual-flow/story add mcp-handler@^2.6.0 @modelcontextprotocol/server@^2.6.0`, then `pnpm --filter @visual-flow/story add -D @modelcontextprotocol/client@^2.6.0`.
  - `lib/server/mcp/request-guard.ts`, `lib/server/mcp/tool.ts` (create): as in *Design*.
  - `lib/server/mcp/option-tools.ts` (create): exports `OPTION_TOOLS: readonly StudioTool[]` with `list_options`, input `z.strictObject({})`, access `read`. It answers with:
    - `styles`: `STYLE_PRESETS`; `paces`: `PACE_PRESETS` (id, title, description);
    - `colours`: id, title and description of each `THEME_PRESETS` entry in the order of `THEME_PRESET_IDS`, then `{ id: 'model', title: 'Let the model choose the colours', description: 'The model picks them when it makes the pictures.' }` (id from `THEME_CHOICE_MODEL`);
    - `fonts`: id, label, category of each `FONT_CATALOGUE` entry in the order of `FONT_IDS`;
    - `shapes`: `{ id, title, use }` from `STORY_SHAPES` and `SHAPE_WORDS` (`components/create/shape-words.ts`);
    - `layouts`: the five rows of the spec's table *Layouts* as `{ kind, fields, meaning }` with `fields` in words, for example `side: left or right; share: 60 or 70`; a constant typed over `STAGING_KINDS`, so that a new kind does not compile without a row;
    - `defaults`: `briefAnswer`-like values of a new storyboard: style, pace, colours, font, shape, taken from `DEFAULT_STORYBOARD_SETTINGS`;
    - `limits`: `{ scenes, title, shows, speech, goalField, ownInstructions, name }` from `SCENE_LIMITS`, `GOAL_FIELD_LIMIT`, `PART_TEXT_LIMIT`, `STORYBOARD_NAME_LIMIT`.
    - Description: `What can be chosen in a brief and for a scene: styles, paces, colours, fonts, shapes, layouts, with the defaults and the limits of the texts. Call it once before you write a brief.`
  - `lib/server/mcp/server.ts` (create): exports `STUDIO_TOOLS: readonly StudioTool[]` (now `[...OPTION_TOOLS]`; later steps add their lists), `INSTRUCTIONS: string` and `mcpHandler: (request: Request) => Promise<Response>`, made with `createMcpHandler((server) => STUDIO_TOOLS.forEach((tool) => registerStudioTool(server, tool)), { serverInfo: { name: 'animastory', version: '0.1.0' }, instructions: INSTRUCTIONS, telemetry: false })`. `INSTRUCTIONS` is this text, paragraphs apart by one blank line:

    > Make storyboards for Animastory, the same ones its studio shows. Order: 1. list_options once: styles, paces, colours, fonts, layouts. 2. create_storyboard with a name, the brief and the scenes, or list_storyboards and get_storyboard for one that exists. 3. set_brief changes the brief; add_scenes, update_scene and delete_scenes change the script. Then give the person the link of the answer. A scene has a title, "shows" (what is seen, never spoken) and "speech" (the exact spoken words).
    >
    > A field that you leave out keeps its value. Keep the words the person gave you, and ask before you rewrite them. When they gave only a topic, write the script yourself and tell them so. Start no line of "speech" with # or >.
    >
    > A storyboard can have several variants of the same script. A tool that needs to know which one says so and names them; give editionId then.
    >
    > Key frames and animated drafts are made on the studio page for now: the step Create behind the link. If the person has the studio page open, ask them to reload it after your changes, because an open page saves its own copy.

  - `app/api/mcp/route.ts` (create): `GET` and `POST`, the same function: `refusedMcpRequest(request) ?? mcpHandler(request)`. No other export.
  - `lib/server/mcp/__tests__/mcp-client.ts` (create), a helper, not a test:
    - `useTempStudio(): void` registers `beforeEach` (new temp folder, `vi.stubEnv('NODE_ENV', 'development')`, `vi.stubEnv('STORY_REQUIRE_LOGIN', '')`, `vi.spyOn(process, 'cwd')` on the folder) and `afterEach` (undo both, remove the folder), as in `app/api/storyboards/__tests__/editions.test.ts`.
    - `connectMcp(): Promise<McpTestClient>` connects a `Client` through `StreamableHTTPClientTransport(new URL('http://localhost:3001/api/mcp'), { fetch })`, where `fetch` makes a `Request` with the header `host: localhost:3001` and gives it to `GET` or `POST` of the route; any other method answers 405.
    - `McpTestClient`: `client`, `call(name, args?): Promise<{ isError: boolean; text: string; data: Record<string, unknown> }>` (`data` is the parsed JSON, `{}` for an error), `close()`.
- Tests:
  - `lib/server/mcp/__tests__/request-guard.test.ts`: 401 with the sentence outside development, and in development with `STORY_REQUIRE_LOGIN=on`; 403 for the hosts `evil.example`, `localhost.evil.example` and none; 403 for the origins `https://evil.example` and `null`; null for `localhost:3001`, `127.0.0.1:3001` and `[::1]:3001`, without an origin and with `http://localhost:3001`.
  - `lib/server/mcp/__tests__/tool.test.ts`: `runStudioTool` with small made-up tools: the result as one JSON text; the message of a `ToolError` and of an `EditionError`; for any other error the sentence of `read` and of `change`, without the text of the error, and one `console.error` (spied); outside development without a Supabase project "Log in to do this." and the tool did not run.
  - `lib/server/mcp/__tests__/server.test.ts`, through `connectMcp`: server name and `INSTRUCTIONS` reach the client; the first paragraph has at most 512 characters; every tool has a title, a description of at most 1,500 characters, and an input schema of type `object` with `additionalProperties: false`; tools with `readOnlyHint` are exactly the ones with access `read`, and those with `destructiveHint` exactly the destructive ones (both read from `STUDIO_TOOLS`, so later steps need no change); an unknown tool gives an error; `GET` of the route answers 405, `POST` with a foreign origin 403, and `POST` outside development 401.
  - `lib/server/mcp/__tests__/option-tools.test.ts`: every id of `STYLE_IDS`, `PACE_IDS`, `THEME_PRESET_IDS` and `model`, `FONT_IDS`, `STORY_SHAPES`, `STAGING_KINDS` is there once, with a title or label; the answer is shorter than 8,000 characters; an extra field is refused with its name.
- Docs: none (P1.6).
- Acceptance: `pnpm check` passes; `pnpm --filter @visual-flow/story build` passes, because the new packages go through the bundler for the first time; `paid-calls.test.ts` and `lib/auth/__tests__/access.test.ts` pass unchanged. By hand, with the dev server: `curl -i -X POST http://localhost:3001/api/mcp -H "Origin: https://evil.example"` answers 403.
- Parallel: yes (with P1.3)

### [x] P1.2 `list_storyboards` and `get_storyboard`
- Files:
  - `lib/server/mcp/fields.ts` (create): as in *Design*.
  - `lib/server/mcp/open-storyboard.ts` (create): `openForTool` only.
  - `lib/server/mcp/answers.ts` (create): as in *Design*.
  - `lib/server/mcp/scene-page.ts` (create):
    - `SCENE_PAGE_CHARS = 40_000`.
    - `scenePage(scenes: readonly StoryboardScene[], from: number): { scenes: StoryboardScene[]; next: number | null }`, pure: scenes from position `from` (counts from 1) as long as the characters of their `shows` and `speech` together stay within `SCENE_PAGE_CHARS`, at least one; `next`: the position to go on with, null at the end.
    - `sceneStanding(doc: StoryboardDoc): Promise<readonly SceneStatus[] | null>`: how each scene stands against the current version. The version is `keyFramesVersion(doc.versions, doc.currentVersionId)`. Without one: `sceneStates` with the board null. With one: `readVersion`; when it cannot be read, has no project, or `scenesOfVersion` is null, the answer is null (not known). The same rules as `standingOf` in `lib/server/edition-states.ts`.
  - `lib/server/mcp/storyboard-tools.ts` (create): exports `STORYBOARD_TOOLS` with both tools, access `read`; `server.ts` (change) adds the list.
  - `list_storyboards`: input `z.strictObject({})`. Answers `{ total, storyboards }` from `listStoryboards()`, newest change first, at most `MAX_LISTED = 100`. An entry: `id`, `name`, `updatedAt`, `scenes`, `versions`, and `variants` (names) only when there is more than one. Description: `The storyboards of the person, newest change first: id, name, last change, number of scenes and versions. At most 100; "total" says how many there are.`
  - `get_storyboard`: input `storyboardId`, `editionId`, `fromScene` (`z.number().int().min(1).optional()`, "Goes on with a long script: the nextScene of the answer before"). Answers:
    - `storyboardId`, `updatedAt`, `link` (step 4 when the variant has versions, else 2 when it has scenes, else 1);
    - `variants` only when there are several: `id`, `name`, `shape`, `isArchived`, and `isOpen` for the one that is shown;
    - `brief`: `briefAnswer(doc)`;
    - `scenes`: `id`, `position`, `title`, `shows`, `speech`, `layout` and `warnings` as in `SceneLine`, `state` (the words of the spec: `state.replaceAll('-', ' ')`; `unknown` when the standing is null) and `changed` (the `changes` of the status) only when the script changed;
    - `nextScene` only when scenes are left;
    - `versions`: `{ total, newest }`, the 10 newest, last one first, each `id`, `made` (`versionModeText`) and `createdAt`; `currentVersionId`.
    - `fromScene` past the last scene: `ToolError('The script has <n> scenes.')`. For a script without scenes only `fromScene` 1 or none is right.
    - Description: `One storyboard: brief, scenes with their full texts, how each scene stands, versions, and the link to the studio. A very long script comes in parts: call again with fromScene set to nextScene.`
- Tests:
  - `lib/server/mcp/__tests__/scene-page.test.ts`: `scenePage`: all in one page; a break exactly at the limit; one scene longer than the limit stands alone; going on from `next` gives every scene once; no scenes. `sceneStanding`: no version (`no-key-frames`, `no-words`); a version made with `addVersion` as in `storyboards-editions.test.ts` whose words then change (`script-changed`); a version without a project (null).
  - `lib/server/mcp/__tests__/storyboard-tools.test.ts`, through `connectMcp`, with storyboards made by the store: the list newest first, empty, and with the names of two variants; 101 storyboards give 100 and `total` 101 (mock `listStoryboards` for this case); `get_storyboard` with scenes, layout, a share on a stored scene layout left out, warnings for a line with `#`, and the link of each step; a malformed id names the field, an unknown one "No such storyboard."; two variants without `editionId` (both named, an archived one marked), with it (right shape and link), with `e9` "No such variant."; `fromScene` past the end; a damaged `storyboard.json` gives "The storyboard could not be read." without a path in the text.
- Docs: none (P1.6).
- Acceptance: `pnpm check` passes. The answer for a storyboard with ten scenes of 500 characters is under 10,000 characters (assert it in the test).
- Parallel: no

### [x] P1.3 One field at a time in the store
- Files: `lib/server/storyboards.ts` (change): `editStoryboard`, the private `saveEdit` that it shares with `updateStoryboard`, and the fourth argument `content` of `createStoryboard`, as in *Design*. Nothing else changes; the route and all callers keep their calls. The document with `content` goes through `storedStoryboardSchema.parse` as before, so wrong content throws before a file is made.
- Tests: `lib/server/__tests__/storyboards-edit.test.ts` (create; `storyboards.test.ts` is long already), with the set-up of `storyboards-editions.test.ts`:
  - a change of the name keeps settings, scenes, notes, approvals, text edits, versions and the current version;
  - two changes that start together, one of the name and one of the goal, both hold;
  - a change that starts together with `addVersion`: the version stays current;
  - `change` that throws: the error comes out, the file has not changed, and the next change works;
  - an unknown and a malformed id: `missing`, and `change` never runs;
  - two variants: without `editionId` it rejects with an `EditionError`; a scene layout set in `e2` is not in `e1`; new words are in both; a colour set in a variant with the shared look is in both, and in one with its own look only there;
  - a change with wrong content (a title of 201 characters) rejects and writes nothing;
  - `createStoryboard` with settings and scenes reads back equal; with wrong scenes it rejects and leaves no folder.
- Docs: none.
- Acceptance: `pnpm check` passes with `storyboards.test.ts` and `storyboards-editions.test.ts` unchanged.
- Parallel: yes (with P1.1)

### [x] P1.4 Scenes: `add_scenes`, `update_scene`, `delete_scenes`
- Files:
  - `lib/server/mcp/script-change.ts` (create), pure:
    - `sceneLayoutSchema`: a discriminated union over `kind` of strict objects as in the spec's table, without `share`; its output fits `Staging`.
    - `sceneFieldsSchema = z.strictObject({ title, shows, speech, layout })`, all optional, limits from `SCENE_LIMITS`; `newScenesSchema`: an array of 1 to `SCENE_LIMITS.scenes` of them. `type SceneFields = z.output<typeof sceneFieldsSchema>`.
    - `scenesOf(fields: readonly SceneFields[], taken: ReadonlySet<string>): StoryboardScene[]`: missing texts are `''`, a title becomes one line (`oneLine`), `layout` becomes `staging`, ids from `newSceneId`, each new id counted as taken.
    - `insertScenes(scenes, added, position?): StoryboardScene[]`. Faults: more than the limit: `The script has 38 scenes and holds at most 40: 2 more fit, 3 were given.`; `position` over `scenes.length + 1`: `The script has 3 scenes: position can be 1 to 4.`
    - `changeScene(scenes, sceneId, change): StoryboardScene[]` with `change` = title, shows, speech, `layout` (`null` takes it away), `position` (its place after the move, 1 to `scenes.length`). It may use `updateScene` of `components/create/scene-list.ts`. Faults: `No scene "scene-x" in the script. Call get_storyboard for the ids.`; a position past the end as above, with the number of scenes.
    - `removeScenes(scenes, sceneIds): StoryboardScene[]`. When one id is not there: `Not in the script: scene-x, scene-y. Nothing was deleted.`
    - Faults are thrown as `ToolError`.
  - `lib/server/mcp/open-storyboard.ts` (change): `editForTool`.
  - `lib/server/mcp/scene-tools.ts` (create): exports `SCENE_TOOLS`; `server.ts` (change) adds the list. All have access `change`, `delete_scenes` is destructive. The change functions run inside `editForTool`, on the scenes of the document at that moment. Links go to step 2.
    - `add_scenes`: `storyboardId`, `editionId`, `scenes` (`newScenesSchema`), `position` (integer from 1, optional). Answers `{ storyboardId, added: string[], scenes: SceneLine[], link }`, `added` being the new ids in order. Description: `Adds scenes to the script, at the end or from a position on. A scene has a title, what it shows (never spoken) and its speech (the exact spoken words). A layout is only for a scene that differs from the story.`
    - `update_scene`: `storyboardId`, `editionId`, `sceneId`, `title`, `shows`, `speech`, `layout` (nullable), `position`. Answers `{ storyboardId, scene: SceneLine, link }`. Without any field to change: `ToolError('Give at least one field to change: title, shows, speech, layout or position.')`. Description: `Changes one scene. A field you leave out keeps its value; layout null means: as the story. position moves the scene. Key frames made before stay. When the words, what it shows or the layout change, the scene then shows as "script changed".`
    - `delete_scenes`: `storyboardId`, `editionId`, `sceneIds` (1 to 40 different ids, else `Each scene id once.`). Answers `{ storyboardId, scenes: SceneLine[], link }`. Description: `Deletes scenes with their words, in all variants of the storyboard. This cannot be undone: ask the person first. If one id is wrong, nothing is deleted.`
- Tests:
  - `lib/server/mcp/__tests__/script-change.test.ts`: each function with its faults and edges: insert at 1, in the middle, at the end, into an empty script; exactly 40 and 41 scenes; move up, down, to its own place, to the end; layout set, taken away, kept; a title with a line break; the input array is not changed.
  - `lib/server/mcp/__tests__/scene-tools.test.ts`, through `connectMcp`: three scenes with their ids and the link; empty fields are allowed; `share` in a scene layout is refused with its name; a title of 201 characters names `scenes.0.title`; a line with `>` gives a warning and is saved; two `update_scene` calls at once on different fields of one scene both hold; a wrong scene id; a delete with one wrong id leaves all; with two variants the words change in both and the layout in one; the answers hold no `speech`.
- Docs: none (P1.6).
- Acceptance: `pnpm check` passes.
- Parallel: no

### [x] P1.5 Brief: `create_storyboard`, `set_brief`
- Files:
  - `lib/server/mcp/brief-change.ts` (create), pure:
    - `briefFields`: zod fields, all optional: `goal` (strict object of optional `audience`, `takeaway`, `purpose`, at most `GOAL_FIELD_LIMIT` each, `""` clears), `style` and `pace` (strict object of optional `presetId` from `STYLE_IDS` / `PACE_IDS` and optional `text`: 1 to `PART_TEXT_LIMIT` characters, not blank, or `null`), `colours` (`THEME_PRESET_IDS` and `THEME_CHOICE_MODEL`), `font` (`FONT_IDS`), `format` (strict object of optional `shape` and `layout`: `stagingSchema`, refused for `speaker` with "The usual layout of a story cannot be the speaker alone").
    - `briefSchema = z.strictObject(briefFields)`, `type BriefChange = z.output<typeof briefSchema>`, `nameField` (trimmed, 1 to `STORYBOARD_NAME_LIMIT`, both faults "The name must be 1 to 120 characters.").
    - `withBrief(settings: StoryboardSettings, change: BriefChange): StoryboardSettings`. Only the given fields change; `model` always stays. Style and pace: `text` given sets own instructions, `null` removes them. Without `text`, another `presetId` drops the own instructions, as in the studio, because they were written for the preset before; the same `presetId` keeps them. A new `shape` keeps the stored layout: it is fitted where it is used. A `layout` is stored as given, without `share` the default counts.
  - `lib/server/mcp/brief-tools.ts` (create): exports `BRIEF_TOOLS`, access `change`; `server.ts` (change) adds the list, so that the order in `STUDIO_TOOLS` is options, storyboards, brief, scenes.
    - `create_storyboard`: `name` (optional, default `DEFAULT_STORYBOARD_NAME`), `brief` (`briefSchema`, optional), `scenes` (`newScenesSchema`, optional). One call of `createStoryboard` with settings `withBrief(DEFAULT_STORYBOARD_SETTINGS, brief)` and `scenesOf(scenes, new Set())`: there is never a storyboard with half of it. Answers `{ storyboardId, brief: BriefAnswer, scenes: SceneLine[], link }`; the link goes to step 2 with scenes, else 1. Description: `Makes a new storyboard, best with its brief and all scenes in this one call. It has no pictures yet. What you leave out has the defaults of list_options. Give the person the link.`
    - `set_brief`: `storyboardId`, `editionId`, `name`, and `briefFields`. Through `editForTool`, with `withBrief(doc.settings, …)` inside the change. Answers `{ storyboardId, brief: BriefAnswer, link }`, link to step 1. Without any field to change: `ToolError('Give at least one field to change: name, goal, style, pace, colours, font or format.')`. Description: `Changes the brief: name, goal, style, pace, colours, font, format. A field you leave out keeps its value. Another style or pace drops own instructions (text) written for the one before. The goal counts for all variants of a storyboard, the look for all that have none of their own, the format for one.`
- Tests:
  - `lib/server/mcp/__tests__/brief-change.test.ts`: each field alone leaves all others as they were (compare the whole settings); one goal field; `""` clears one; own instructions set, kept with the same preset, dropped with another, removed with `null`, set together with a preset; shape alone keeps a stored `beside`; layout alone keeps the shape; `model` stays; the input is not changed.
  - `lib/server/mcp/__tests__/brief-tools.test.ts`, through `connectMcp`: a storyboard with only defaults; with brief and three scenes in one call, read back by `readStoryboard`; a wrong scene in the call leaves no storyboard behind; a name of 121 characters and a blank one give the sentence; an unknown style names the known ones; the speaker as the usual layout gives its sentence; a misspelt field is named; no field at all; `set_brief` and `add_scenes` at once both hold; with two variants a colour goes to both with the shared look and only to one with its own look (`changeEdition` with `hasOwnLook`), the format only to one.
- Docs: none (P1.6).
- Acceptance: `pnpm check` passes.
- Parallel: no

### [x] P1.6 The whole way, and the docs
- Files:
  - `lib/server/mcp/__tests__/whole-way.test.ts` (create): one test through `connectMcp`: `list_options`, `create_storyboard` with a brief and three scenes, `update_scene`, `add_scenes` in the middle, `delete_scenes`, `set_brief` with one goal field, `get_storyboard`. Then `GET` of `app/api/storyboards/[id]/route.ts` gives the same name, settings and scenes as `get_storyboard`. A second test: the tool names of the server are exactly the eight of P1 in the spec.
- Tests: the file above.
- Docs:
  - `docs/product-modules/story/mcp-server.md`: status `InProgress`; "None of this is built yet" becomes what is built (P1, on the dev server) and what is not; in *get_storyboard* the field `fromScene` with `nextScene`, the 40,000 characters, the state `unknown` and the 10 newest versions; in *list_storyboards* the 100 and `total`; in *update_scene* that the answer holds the scene without its texts; in *set_brief* what another `presetId` does to own instructions; a short part *Connect on the dev server* with `claude mcp add --transport http animastory http://localhost:3001/api/mcp` and the note about an open studio page; in *Code* the real files and tests. `US-MCP-001` gets `Done` only after the check by hand.
  - `docs/product-modules/story/README.md` and `storyboard-studio.md`: status of the MCP server row to `InProgress`.
  - `docs/technical-architecture/adr-027-mcp-server.md`: only the sentence "Nothing of it is built yet." goes.
  - `AGENTS.md`: the row in the Feature map gets the code (`app/api/mcp/`, `lib/server/mcp/` with one line per file group) and the tests.
- Acceptance: `pnpm check` and `pnpm --filter @visual-flow/story build` pass. By hand:
  1. Start the story app of this worktree (`pnpm dev:story`; when port 3001 is taken, `pnpm --filter @visual-flow/story exec next dev -p 3012 --webpack`, and use that port below).
  2. In a scratch folder write `mcp.json`: `{ "mcpServers": { "animastory": { "type": "http", "url": "http://localhost:3001/api/mcp" } } }`. Run `claude -p "Make a storyboard about why our support team should answer in one hour, with three scenes, for team leads. Give me the link." --mcp-config mcp.json --strict-mcp-config --allowedTools "mcp__animastory__*"`. This leaves the user's own configuration as it is. `claude` is not on the PATH of this computer: inside the desktop app its path is in the environment variable `CLAUDE_CODE_EXECPATH`.
  3. Open the link in the browser: *Brief* and *Script* show the same name, goal, look and three scenes, and the console has no error.
  4. A second run changes the title of the second scene and nothing else; the page shows it after a reload.
  5. Stop only the server that was started here.
- Parallel: no

## Risks and edge cases

- **An open studio page can write over a change.** The page saves its whole copy. P3.3 solves it. Until then `INSTRUCTIONS` and the spec say to reload the page.
- **A tool answer that is lost on the way.** A repeated `create_storyboard` or `add_scenes` makes things twice. The storyboard is not harmed, and the list shows both.
- **Other programs on the same computer** can reach the dev endpoint, as they can reach the other routes of the dev server. The guard is against web pages only.
- **Layouts are a union in the input schema (`oneOf`).** Claude Code and Codex are expected to take it. When a harness does not, P5 finds it; the fix is flat fields.
- **Node 20 in CI**, a newer one on this computer: the three packages say Node 20 or later.
- **The versions of the three packages** belong together: raise them in one change.
- **`feat/freestyle` adds a style and `feat/variant-types` changes variants.** The tools read ids and lists from the code, so tests must compare with `STYLE_IDS` and not with written-out lists.

## Deviations from the master plan

No change of scope. The steps are cut differently, so the one-line steps of the master plan need these words:

1. `list_options` moves from P1.2 to P1.1, because a server without a tool cannot be tested.
2. P1.4 is split: P1.4 holds the three scene tools, P1.5 `create_storyboard` and `set_brief`, with the tests of each tool in its own step. The old P1.5 (test through the route, check by hand) is P1.6, with the docs.
3. `createStoryboard` takes settings and scenes too, so a new storyboard is saved in one write.

Added to the spec, small, written down in P1.6: `get_storyboard` gives a very long script in parts (`fromScene`, `nextScene`), because a script may hold over 900,000 characters and harnesses cut long answers off; `list_storyboards` stops at 100 and says the total; the state of a scene can be `unknown`; `update_scene` answers with the scene without its texts.

## Review

**Check by hand (2026-12-28).** `claude -p` could not run: the program has no log-in outside the desktop app. Instead an agent that knew only the address of the server did both runs over JSON-RPC: 4 tool calls, no error answer. The studio showed name, goal, look and the three scenes, the changed title, and no console errors. The check with the real client is open (P5 at the latest), so `US-MCP-001` stays `InProgress`.

**Round 1 (Opus): no blocking and no plan findings, 6 nits, all fixed in `P1.fix`.** Empty objects passed as a change in `set_brief`; `list_options` offered `share` for scenes; the texts of `update_scene` and `set_brief` were wrong for a title and for a variant with its own look; `create_storyboard` refused an empty list of scenes; the whole-way test compared a mapping with itself.

For later: the layout schema stands five times in `tools/list` and is most of its length.
