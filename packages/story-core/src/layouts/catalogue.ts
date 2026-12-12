import { bodyItems, layoutOf, type SpecKeySnapshot } from '../storyboard-spec';
import { COMPARE } from './entries/compare';
import { CYCLE } from './entries/cycle';
import { SEQUENCE } from './entries/sequence';
import { SIDES } from './entries/sides';
import { TIMELINE } from './entries/timeline';
import { TREE } from './entries/tree';
import { SHARED_FIELDS, type SpecLayoutEntry } from './types';

export { SHARED_FIELDS } from './types';
export type { LaterPhase, SpecFieldKey, SpecLayoutEntry, Tracks } from './types';

/**
 * The layout registry of the storyboard spec: what each layout looks like, the
 * words of a brief that ask for it, the fields it reads and its defaults. The
 * guide text, the draft schema and the checker all read it. A new layout is one
 * entry in a file of its own (`entries/`), listed in `SPEC_LAYOUTS`.
 */

const CENTER: SpecLayoutEntry = {
  name: 'center',
  picture: 'One element alone in the middle, large.',
  briefWords: ['one big', 'alone', 'in the middle', 'headline', 'the one thing to remember'],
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
    {
      brief: 'One huge number, with what it counts below.',
      spec: `### Key snapshot: trees
- layout: center
- items: 8,500 — trees planted
- look: stat
- say: We planted eight and a half thousand trees.`,
    },
  ],
};

const ROW: SpecLayoutEntry = {
  name: 'row',
  picture: 'Two to five elements side by side, each centred in its share of the width.',
  briefWords: ['side by side', 'in a row', 'left to right', 'next to each other'],
  reads: ['items', 'widths', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 1 },
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one' },
  largeFor: [3, 5],
  examples: [
    {
      brief: 'Three speakers side by side, the topic in small text under each name.',
      spec: `### Key snapshot: speakers
- layout: row
- items: Nora (user) — Opening talk, Sam (user) — Live demo, Priya (user) — Your questions
- look: icon-top
- say:
  - Nora opens.
  - Sam shows the product.
  - And Priya answers you.`,
    },
    {
      brief: 'Three survey numbers. Then the reply rate stands out and the others fade.',
      spec: `### Key snapshot: survey
- layout: row
- items: 640 — Replies, 82% — Reply rate, 4.6 — Average score
- look: stat
- say:
  - We got 640 replies.
  - That is 82 percent.
  - You gave us a 4.6.
### Key snapshot: reply rate
- layout: row
- items: 82%
- others: dim
- bigger: 82%
- say: Our best reply rate ever.`,
    },
  ],
};

const COLUMN: SpecLayoutEntry = {
  name: 'column',
  picture: 'Elements one under another, lined up on the left, as one block in the middle.',
  briefWords: ['list', 'bullets', 'one under another', 'top to bottom'],
  insteadUse: 'For more than six elements, use columns or grid.',
  reads: ['items', 'widths', 'heights', 'numbers', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 1 },
  isList: true,
  defaults: { size: 'normal', reveal: 'one-by-one' },
  examples: [
    {
      brief: 'A heading, and under it a list on the left that shows how far each task is. The internet is a risk.',
      spec: `### Key snapshot: office move
- layout: column
- title: Office move
- items: Lease (file-text, done), Furniture (armchair, in-progress), Internet (wifi, warning, blocked), Parking (car, todo)
- widths: 40%, 60%
- say:
  - The lease is signed.
  - The furniture is on its way.
  - The internet line is blocked.
  - And parking comes last.`,
    },
  ],
};

const COLUMNS: SpecLayoutEntry = {
  name: 'columns',
  picture: 'One to four columns, each a stack of elements; all start at the same height.',
  briefWords: ['two columns', 'three columns', 'left side … right side', 'split into', 'now, next, later'],
  insteadUse: 'For a single column, use column; for rows that line up, use grid.',
  reads: ['columns', 'items', 'headers', 'widths', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 1 },
  isList: true,
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one' },
  examples: [
    {
      brief: 'Three columns, Now, Next and Later, each with its items.',
      spec: `### Key snapshot: plan
- layout: columns
- columns: Food drive, Weekend cleanup | Coat collection | Summer fair
- headers: Now, Next, Later
- say:
  - The food drive runs now.
  - So does the weekend cleanup.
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
  reads: ['items', 'rows', 'headers', 'gridColumns', 'widths', 'heights', 'at', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 1 },
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one' },
  examples: [
    {
      brief: 'A thin strip with our name across the top, two tiles below that fill the rest.',
      spec: `### Key snapshot: release
- layout: grid
- rows: Acme (hexagon) | Search (search), Dark mode (moon)
- heights: 20%, 80%
- say:
  - This is Acme.
  - Search is faster.
  - And there is a dark mode.`,
    },
    {
      brief: 'Four quadrants: Strengths top-left, Weaknesses top-right, Opportunities below, then Threats. One short line in each.',
      spec: `### Key snapshot: quadrants
- layout: grid
- items: Strengths [Loyal donors], Weaknesses [Small staff], Opportunities [New city grants], Threats [Rising costs]
- at: Strengths top-left, Weaknesses top-right, Opportunities bottom-left, Threats bottom-right
- say:
  - Our strength is loyal donors.
  - Our weakness is a small staff.
  - New city grants are an opportunity.
  - And rising costs are a threat.`,
    },
    {
      brief: 'The goal shrinks into the top-left corner and stays there while we move on to the two sources.',
      spec: `### Key snapshot: goal
- layout: grid
- items: Plant 10,000 trees
- at: Plant 10,000 trees top-left
- look: text · size: small
- say: That is our goal.
### Key snapshot: sources
- via: move on
- layout: row
- items: Schools (graduation-cap), Companies (building-2)
- say:
  - Schools help.
  - So do local companies.`,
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
  mainWord: 'the element on the left',
  items: { min: 1 },
  isList: true,
  defaults: { size: 'normal', reveal: 'one-by-one', lines: false, mainLook: 'icon-bare' },
  examples: [
    {
      brief: 'A narrow strip on the left with the inbox icon, three points on the right.',
      spec: `### Key snapshot: inbox
- layout: sidebar
- main: Inbox (inbox)
- items: Sort (funnel), Answer (reply), Archive (archive)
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
  insteadUse: 'For one element next to its details, use sidebar. For a boss above a team, use row with the boss as its title.',
  reads: ['main', 'mainLook', 'items', 'lines', ...SHARED_FIELDS],
  needsMain: true,
  mainWord: 'the element in the centre',
  items: { min: 2 },
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true, mainLook: 'icon-top-circle' },
  examples: [
    {
      brief: 'The platform in the middle, three integrations around it.',
      spec: `### Key snapshot: integrations
- layout: ring
- main: Platform (layers)
- items: Email (mail), Calendar (calendar), Chat (message-circle)
- say:
  - It talks to your email.
  - Your calendar.
  - And your chat.`,
    },
  ],
};

export const SPEC_LAYOUTS: readonly SpecLayoutEntry[] = [CENTER, ROW, COLUMN, COLUMNS, GRID, SIDEBAR, RING, SEQUENCE, TIMELINE, TREE, COMPARE, SIDES, CYCLE];

/** The registry entry of a key snapshot, by its layout, or the one its content asks for, with the defaults for its number of items. */
export function layoutEntry(snapshot: SpecKeySnapshot): SpecLayoutEntry | undefined {
  const name = layoutOf(snapshot);
  const entry = SPEC_LAYOUTS.find((each) => each.name === name);
  const count = bodyItems(snapshot).length;
  const isLarge = entry?.largeFor !== undefined && count >= entry.largeFor[0] && count <= entry.largeFor[1];
  return entry && isLarge ? { ...entry, defaults: { ...entry.defaults, size: 'large' } } : entry;
}
