import { naturalSize } from '../verbs/children';
import { expandCards, type ScriptElement } from '../verbs/cards';
import type { CastMention, CastPicture } from '../verbs/spec-cast';
import type { VerbStep } from '../verbs/script';
import type { Size } from '../verbs/arrange';
import type { SpecSize } from '../storyboard-spec';

/**
 * The steps of the two key snapshots that move the camera. They go when the spec
 * gets `via` (KL3).
 */

const SIZE_FACTOR: Readonly<Record<SpecSize, number>> = { hero: 1.6, large: 1.25, normal: 1, small: 0.75 };
/** Widest box a size gives, in design pixels (the frame is 1920 wide): a long statement stays inside the frame. */
const MAX_WIDTH = 1760;

export function zoomSteps(picture: CastPicture, elements: readonly ScriptElement[]): VerbStep[] {
  const { snapshot, main, items } = picture;
  if (!main) return [];
  const ids = items.map((item) => item.id);
  const size = sizeOf(snapshot.size, ids[0], elements);
  const why = `pattern ${snapshot.pattern}${snapshot.name ? ` (${snapshot.name})` : ''}`;
  if (snapshot.pattern === 'zoom-into') {
    // Everything else fades in place first (an interim snapshot), then the camera moves.
    return [{ verb: 'zoom', into: shownId(main), fadeFirst: true, ...(ids.length > 0 ? { reveal: ids, ...size } : {}), line: snapshot.say[0] ?? '', why }];
  }
  const [move = '', ...lines] = snapshot.say;
  return [
    // The icon flies to the side and grows; the label and everything else leave.
    { verb: 'decompose', from: main.id, keep: ['icon'], into: 'rail', fadeFirst: true, line: move, interim: true, why },
    {
      verb: 'explain',
      main: `${main.id}-icon`,
      children: ids,
      layout: 'right',
      connect: snapshot.lines ?? false,
      ...(snapshot.reveal === 'together' ? { together: true, line: lines[0] ?? '' } : { lines }),
      ...size,
      why,
    },
  ];
}

/** The id of what shows an element: its own, or that of the part it shows as. */
const shownId = ({ id, shows }: CastMention): string => (shows === 'icon' || shows === 'title' ? `${id}-${shows}` : id);

/** The size token as a box for these elements, or nothing for their own size. */
function sizeOf(token: SpecSize | undefined, first: string | undefined, elements: readonly ScriptElement[]): { size?: Size } {
  if (!token || token === 'normal' || first === undefined) return {};
  const parts = expandCards(elements.filter((element) => element.id === first));
  const own = parts.find((element) => element.id === first);
  if (!own) return {};
  const base = naturalSize(own, parts);
  const factor = Math.min(SIZE_FACTOR[token], Math.max(1, MAX_WIDTH / base.width));
  return { size: { width: Math.round(base.width * factor), height: Math.round(base.height * factor) } };
}
