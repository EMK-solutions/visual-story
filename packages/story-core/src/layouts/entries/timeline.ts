import { bodyItems } from '../../storyboard-spec';
import type { CastPicture } from '../../verbs/spec-cast';
import { regionAreas } from '../../verbs/place-regions';
import { MIN_TEXT } from '../../verbs/place-size';
import { TRACK_GAP, trackSizes } from '../../verbs/place-tracks';
import { STOP_FONT, stopNeed } from '../../verbs/stop-card';
import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

const MOST_STOPS = 7;
/** The feature `caption` refuses a longer one by itself, with this number. */
const MOST_CAPTION_LETTERS = 40;
const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };

/** Labels and captions that do not fit on two lines at the smallest type. */
function lengthIssues({ snapshot, items }: CastPicture): string[] {
  const { widths } = snapshot;
  const tracks = widths?.length === items.length ? widths : items.map(() => 1);
  const cells = trackSizes(tracks, regionAreas(FRAME, false).body.width, TRACK_GAP);
  return items.flatMap(({ item, caption }, index) => {
    const room = ((cells[index] ?? 0) * STOP_FONT) / MIN_TEXT;
    const tooLong = (text: string, name: string, limit = Infinity): string[] => {
      const need = stopNeed(text, 2);
      const most = Math.floor(([...text].length * room) / need);
      return need <= room || most >= limit ? [] : [`${name} is too long for a stop of ${items.length}; at most ${most} letters`];
    };
    return [...tooLong(item.label, `"${item.label}"`), ...tooLong(caption ?? '', `the caption of "${item.label}"`, MOST_CAPTION_LETTERS)];
  });
}

function check(picture: CastPicture): string[] {
  const { snapshot, items } = picture;
  if (items.length === 0) return [];
  if (items.length === 1) return ['a timeline needs at least two stops; use center for one'];
  if (items.length > MOST_STOPS) return [`a timeline takes at most seven stops, not ${items.length}; use grid, or fewer stops`];
  const written = bodyItems(snapshot);
  const stats = items.filter(({ drawn }) => drawn === 'stat').map(({ item }) => `"${item.label}"`);
  return [
    ...(stats.length > 0 ? [snapshot.look === 'stat' ? 'a timeline shows its labels as stops; leave look: stat out' : `${stats.join(', ')} ${stats.length === 1 ? 'is a stat' : 'are stats'} on screen and can't become a stop of a timeline while it stays there; use another layout`] : []),
    ...(snapshot.direction === 'down' ? ['a timeline runs across; use sequence with direction: down'] : []),
    ...written.filter(({ status }) => status !== undefined).map(({ label }) => `"${label}" is a stop of a timeline and can't have a status; leave it out, or say it in the caption`),
    ...written.filter(({ subItems = [] }) => subItems.length > 0).map(({ label }) => `"${label}" is a stop of a timeline and can't hold sub-items; leave them out, or say them`),
    ...lengthIssues(picture),
  ];
}

export const TIMELINE: SpecLayoutEntry = {
  name: 'timeline',
  picture: 'Stops side by side on one horizontal line, each with its caption above the line and its label below.',
  briefWords: ['timeline', 'roadmap', 'milestones', 'quarters', 'dates'],
  reads: ['items', 'widths', ...SHARED_FIELDS],
  needsMain: false,
  // The rules are in `check`, which says what to do; a lower minimum keeps the general "needs items" for an empty one only.
  items: { min: 1, max: MOST_STOPS },
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true },
  tracks: ({ items }) => ({ columns: { word: 'stop', names: items.map(({ label }) => label), count: items.length } }),
  check,
  examples: [
    {
      brief: 'A roadmap: the quarters from left to right on a line, with what ships in each below.',
      spec: `### Key snapshot: roadmap
- layout: timeline
- items: Billing rewrite — Q1, Mobile app — Q2, Public API — Q3, Data export — Q4
- say:
  - In the first quarter we rewrite billing.
  - The mobile app comes in the second.
  - Then we open the API.
  - And we close the year with data export.`,
    },
  ],
};
