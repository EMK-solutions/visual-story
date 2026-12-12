import { bodyItems, layoutOf, type SpecKeySnapshot, type SpecLayout, type SpecLook, type SpecReveal, type SpecSize } from '../storyboard-spec';

/**
 * The layout registry of the storyboard spec: what each layout looks like, the
 * words of a brief that ask for it, the fields it reads and its defaults. The
 * guide text, the draft schema and the checker all read it, so a new layout is
 * one entry here.
 */

export type SpecFieldKey = Exclude<keyof SpecKeySnapshot, 'name' | 'via' | 'layout' | 'pattern'>;

export interface SpecLayoutEntry {
  name: SpecLayout;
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
  /** With this many items, from and to, the default size is `large`: they fill the room. */
  largeFor?: readonly [from: number, to: number];
  /** The user's words → key snapshots in spec text (`### Key snapshot: …` and its fields). */
  examples: ReadonlyArray<{ brief: string; spec: string }>;
}

/** What every layout reads. */
export const SHARED_FIELDS: readonly SpecFieldKey[] = ['title', 'titleLayout', 'others', 'look', 'size', 'bigger', 'reveal', 'say'];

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
  largeFor: [3, 5],
  examples: [
    {
      brief: 'Three pillars with icons. Zoom into Growth, then back to all, Growth larger than the rest.',
      spec: `### Key snapshot: pillars
- layout: row
- items: Hiring (users), Growth (sprout), Pay (wallet)
- look: icon-top · reveal: together
- say: Three pillars.
### Key snapshot: growth
- via: zoom into Growth
- layout: center
- items: Growth (sprout)
- say: This one is growth.
### Key snapshot: growth first
- via: back
- layout: row
- items: Hiring (users), Growth (sprout), Pay (wallet)
- look: icon-top · bigger: Growth
- say: Remember growth.`,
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
  - Two things run now.
  - Next is the coat collection.
  - And the fair comes later.`,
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
      brief: 'The goal shrinks into the top-left corner and stays there while we move on to the three sources.',
      spec: `### Key snapshot: goal
- layout: grid
- items: Plant 10,000 trees
- at: Plant 10,000 trees top-left
- look: text · size: small
- say: That is our goal.
### Key snapshot: sources
- via: move on
- layout: row
- items: Schools (graduation-cap), Companies (building-2), Donors (heart)
- say:
  - Schools help.
  - So do local companies.
  - And our donors.`,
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

export const SPEC_LAYOUTS: readonly SpecLayoutEntry[] = [CENTER, ROW, COLUMN, COLUMNS, GRID, SIDEBAR, RING];

/** The registry entry of a key snapshot, by its layout, or the one its content asks for, with the defaults for its number of items. */
export function layoutEntry(snapshot: SpecKeySnapshot): SpecLayoutEntry | undefined {
  const name = layoutOf(snapshot);
  const entry = SPEC_LAYOUTS.find((each) => each.name === name);
  const count = bodyItems(snapshot).length;
  const isLarge = entry?.largeFor !== undefined && count >= entry.largeFor[0] && count <= entry.largeFor[1];
  return entry && isLarge ? { ...entry, defaults: { ...entry.defaults, size: 'large' } } : entry;
}
