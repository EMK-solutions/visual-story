import { layoutOf, type SpecKeySnapshot, type SpecLayout, type SpecLook, type SpecPattern, type SpecReveal, type SpecSize } from '../storyboard-spec';

/**
 * The layout registry of the storyboard spec: what each layout looks like, the
 * words of a brief that ask for it, the fields it reads and its defaults. The
 * guide text, the draft schema and the checker all read it, so a new layout is
 * one entry here.
 */

export type SpecFieldKey = Exclude<keyof SpecKeySnapshot, 'name' | 'via' | 'layout' | 'pattern'>;

export interface SpecLayoutEntry {
  name: SpecLayout | SpecPattern;
  /** What the audience sees, in one sentence. */
  picture: string;
  /** Words of a brief that ask for this layout. No word belongs to two layouts. */
  briefWords: readonly string[];
  /** When another layout is the better choice. */
  insteadUse?: string;
  /** The fields it acts on; any other field does nothing in it. */
  reads: readonly SpecFieldKey[];
  needsMain: boolean;
  /** How many body items it takes. Without `max`, the room on the frame decides. */
  items: { min: number; max?: number };
  /** `mainLook` is for a main that enters; one already on screen keeps its look. */
  defaults: { size?: SpecSize; reveal?: SpecReveal; lines?: boolean; mainLook?: SpecLook };
  /** The user's words → key snapshots in spec text (`### Key snapshot: …` and its fields). */
  examples: ReadonlyArray<{ brief: string; spec: string }>;
}

/** What every layout reads. The two zoom patterns read less. */
export const SHARED_FIELDS: readonly SpecFieldKey[] = ['title', 'titleLayout', 'others', 'look', 'size', 'reveal', 'say'];

const CENTER: SpecLayoutEntry = {
  name: 'center',
  picture: 'One element alone in the middle, large.',
  briefWords: ['one big', 'alone', 'in the middle', 'headline', 'the one thing to remember'],
  insteadUse: 'With other elements around it, use ring; with details next to it, use sidebar.',
  reads: ['items', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 1, max: 1 },
  defaults: { size: 'hero', reveal: 'one-by-one' },
  examples: [
    {
      brief: 'End on one sentence, alone and big.',
      spec: `### Key snapshot: takeaway
- layout: center
- items: Ask before you build
- look: text
- say: Ask before you build.`,
    },
  ],
};

const ROW: SpecLayoutEntry = {
  name: 'row',
  picture: 'Two to five elements side by side, each centred in its share of the width.',
  briefWords: ['side by side', 'in a row', 'left to right', 'next to each other'],
  insteadUse: 'For more than five elements, use grid.',
  reads: ['items', 'widths', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 1 },
  defaults: { size: 'normal', reveal: 'one-by-one' },
  examples: [
    {
      brief: 'Three big icons side by side, no heading.',
      spec: `### Key snapshot: promises
- layout: row
- items: Speed (zap), Safety (shield), Support (headset)
- look: icon · size: large
- say:
  - We are fast.
  - We are safe.
  - And we are there for you.`,
    },
  ],
};

const COLUMN: SpecLayoutEntry = {
  name: 'column',
  picture: 'Elements one under another, lined up on the left, as one block in the middle.',
  briefWords: ['list', 'bullets', 'one under another', 'top to bottom'],
  insteadUse: 'For more than six elements, use columns or grid.',
  reads: ['items', 'heights', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 1 },
  defaults: { size: 'normal', reveal: 'one-by-one' },
  examples: [
    {
      brief: 'A heading that stays, four points under it.',
      spec: `### Key snapshot: rules
- layout: column
- title: How we triage
- items: Outages first (siren), Paying customers (credit-card), Bugs before questions (bug), Ideas last (lightbulb)
- say:
  - Outages come first.
  - Then paying customers.
  - Bugs go before questions.
  - And ideas come last.`,
    },
  ],
};

const COLUMNS: SpecLayoutEntry = {
  name: 'columns',
  picture: 'One to four columns, each a stack of elements; all start at the same height.',
  briefWords: ['two columns', 'three columns', 'left side … right side', 'split into', 'now, next, later'],
  insteadUse: 'For a single column, use column; for rows that line up, use grid.',
  reads: ['columns', 'items', 'widths', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 1 },
  defaults: { size: 'normal', reveal: 'one-by-one' },
  examples: [
    {
      brief: 'A third for the old setup, the rest for the new.',
      spec: `### Key snapshot: old and new
- layout: columns
- columns: Spreadsheets (table), Email (mail) | Shared board (kanban), Live reports (chart-line), Alerts (bell)
- widths: 33%, 67%
- say:
  - We worked in spreadsheets.
  - And by email.
  - Now there is one shared board.
  - With live reports.
  - And alerts.`,
    },
    {
      brief: 'Three columns, Now, Next and Later, each with its items.',
      spec: `### Key snapshot: plan
- layout: columns
- columns: Now [Food drive, Weekend cleanup] | Next [Coat collection] | Later [Summer fair]
- look: container
- say:
  - The food drive and the weekend cleanup are running now.
  - Next is the coat collection.
  - And the summer fair comes later.`,
    },
  ],
};

const GRID: SpecLayoutEntry = {
  name: 'grid',
  picture: 'Elements in rows and columns of equal cells, or each in a named cell such as top-left.',
  briefWords: ['grid', '2 by 2', 'quadrants', 'tiles', 'top-left', 'corners', 'a strip across the top'],
  insteadUse: 'For two to four elements without a position, use row.',
  reads: ['items', 'rows', 'gridColumns', 'widths', 'heights', 'at', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 1 },
  defaults: { size: 'normal', reveal: 'one-by-one' },
  examples: [
    {
      brief: 'Two big topics above a row of four.',
      spec: `### Key snapshot: topics
- layout: grid
- rows: Product (package), Service (headset) | Price (tag), Design (palette), Speed (zap), Quality (award)
- heights: 60%, 40%
- look: icon-top · reveal: together
- say: Product and service, and the four things people ask about.`,
    },
    {
      brief: 'A thin strip with our name across the top, three tiles below that fill the rest.',
      spec: `### Key snapshot: release
- layout: grid
- rows: Acme (hexagon) | Search (search), Dark mode (moon), Sharing (share-2)
- heights: 20%, 80%
- say:
  - This is Acme.
  - Search is faster.
  - There is a dark mode.
  - And you can share.`,
    },
    {
      brief: 'Four tiles, with the alerts in the top-right corner.',
      spec: `### Key snapshot: dashboard
- layout: grid
- items: Alerts (bell), Reports (file-text), Team (users), Goals (target)
- at: Alerts top-right
- say:
  - Alerts come first.
  - Then the reports.
  - The team.
  - And the goals.`,
    },
    {
      brief: 'The logo shrinks into the bottom-right corner and stays there.',
      spec: `### Key snapshot: logo
- layout: grid
- items: Acme (hexagon)
- at: Acme bottom-right
- look: icon · size: small
- say: This is Acme.
### Key snapshot: next steps
- layout: row
- items: Pilot (flask-conical), Rollout (rocket)
- others: keep
- say:
  - First a pilot.
  - Then the rollout.`,
    },
  ],
};

const SIDEBAR: SpecLayoutEntry = {
  name: 'sidebar',
  picture: 'One large element in a narrow strip on the left, the others as a list on the right.',
  briefWords: ['X on the left, details on the right', 'keep X at the side', 'rail'],
  insteadUse: 'When both sides hold several elements, use columns.',
  reads: ['main', 'mainLook', 'items', 'widths', 'lines', ...SHARED_FIELDS],
  needsMain: true,
  items: { min: 1 },
  defaults: { size: 'normal', reveal: 'one-by-one', lines: false, mainLook: 'icon-bare' },
  examples: [
    {
      brief: 'A narrow strip on the left with the inbox icon, three points on the right.',
      spec: `### Key snapshot: inbox
- layout: sidebar
- main: Inbox (inbox)
- items: Sort (filter), Answer (reply), Archive (archive)
- widths: 20%, 80%
- say:
  - Sort what comes in.
  - Answer what matters.
  - Archive the rest.`,
    },
  ],
};

const RING: SpecLayoutEntry = {
  name: 'ring',
  picture: 'One element in the middle, the others on a circle around it, each joined to it by a line.',
  briefWords: ['around', 'hub', 'at the centre', 'ecosystem', 'connected to'],
  insteadUse: 'For one element next to its details, use sidebar. For a boss and a team, or any top and below, use row with the top as its title.',
  reads: ['main', 'mainLook', 'items', 'lines', ...SHARED_FIELDS],
  needsMain: true,
  items: { min: 2 },
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true, mainLook: 'icon-top-circle' },
  examples: [
    {
      brief: 'The platform in the middle, five integrations around it.',
      spec: `### Key snapshot: integrations
- layout: ring
- main: Platform (layers)
- items: Email (mail), Calendar (calendar), Chat (message-circle), Files (folder), Billing (credit-card)
- say:
  - It talks to your email.
  - Your calendar.
  - Your chat.
  - Your files.
  - And your billing.`,
    },
  ],
};

const ZOOM_INTO: SpecLayoutEntry = {
  name: 'zoom-into',
  picture: 'The camera moves into one element on screen, and its items appear inside the view.',
  briefWords: ['zoom into', 'look inside', 'closer look'],
  insteadUse: 'When the brief does not ask for a zoom, use sidebar.',
  reads: ['main', 'items', 'look', 'size', 'reveal', 'say'],
  needsMain: true,
  items: { min: 0 },
  defaults: { size: 'normal', reveal: 'together' },
  examples: [
    {
      brief: 'Zoom into payments: checkout and refunds.',
      spec: `### Key snapshot: pillars
- layout: row
- items: Payments (wallet), Search (search)
- reveal: together
- say: We have two pillars.
### Key snapshot: payments
- pattern: zoom-into
- main: Payments
- items: Checkout (shopping-cart), Refunds (undo-2)
- say: Payments covers checkout and refunds.`,
    },
  ],
};

const RAIL_DETAIL: SpecLayoutEntry = {
  name: 'rail-detail',
  picture: 'One element on screen goes to the left as its icon, the rest leaves, and its items appear on the right, one by one.',
  briefWords: ['zoom in and explain', 'zoom in and list'],
  insteadUse: 'When the brief does not ask for a zoom, use sidebar.',
  reads: ['main', 'items', 'lines', 'look', 'size', 'reveal', 'say'],
  needsMain: true,
  items: { min: 1 },
  defaults: { size: 'normal', reveal: 'one-by-one', lines: false },
  examples: [
    {
      brief: 'Zoom in on face detection and list what it does.',
      spec: `### Key snapshot: features
- layout: row
- items: Face detection (scan-face), Search (search)
- reveal: together
- say: Two features do the work.
### Key snapshot: face detection
- pattern: rail-detail
- main: Face detection
- items: Find faces (scan-search), Group people (users)
- say:
  - Let's look at face detection.
  - It finds every face.
  - And it groups the same person.`,
    },
  ],
};

export const SPEC_LAYOUTS: readonly SpecLayoutEntry[] = [CENTER, ROW, COLUMN, COLUMNS, GRID, SIDEBAR, RING, ZOOM_INTO, RAIL_DETAIL];

/** The zoom patterns: a choice among the layouts for the model, `pattern` in the spec. */
export const SPEC_PATTERNS: readonly SpecPattern[] = ['zoom-into', 'rail-detail'];

/** The registry entry of a key snapshot, by its pattern, its layout, or the layout its content asks for. */
export function layoutEntry(snapshot: SpecKeySnapshot): SpecLayoutEntry | undefined {
  const name = snapshot.pattern ?? layoutOf(snapshot);
  return SPEC_LAYOUTS.find((entry) => entry.name === name);
}
