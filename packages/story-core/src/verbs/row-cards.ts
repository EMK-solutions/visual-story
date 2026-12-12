import { layoutEntry } from '../layouts/catalogue';
import type { StoryboardSpec } from '../storyboard-spec';
import { castSpec, type CastPicture } from './spec-cast';
import { eachSnapshot } from './spec-tidy';

/**
 * An icon over its label is the default of some rows, sequences and trees, and takes more height
 * than a card. Where such a picture stays on screen beside something large there may be no room for
 * both, while its cards would leave enough: then `look: icon-label` belongs in that picture.
 * Whether it helps is tried, never guessed.
 */

/** An issue of a picture that has too little room, with its label. */
const NO_ROOM = /^(\d+\.\d+)\b.*(?:\b(?:does|do) not fit\b|\boverlap\b|\bno room\b)/;
/** Each trial compiles the whole story. */
const MAX_TRIALS = 3;

export interface RowCards {
  /** The spec with the look written out. It compiles. */
  spec: StoryboardSpec;
  /** The key snapshots it is written in, as `1.1`. */
  places: string[];
}

export interface RowCardsCheck {
  issuesOf: (spec: StoryboardSpec) => readonly string[];
  /** Whether the look may be written there. Omitted: anywhere. */
  isAllowed?: (spec: StoryboardSpec) => boolean;
}

/** The labels of the pictures with too little room. */
const crowded = (issues: readonly string[]): string[] => issues.flatMap((issue) => NO_ROOM.exec(issue)?.[1] ?? []);

/** Its items have the icon over the label by default, and one of them came in here and is on screen in `later`. */
function isSourceOf(picture: CastPicture, later: CastPicture): boolean {
  const { snapshot, written, items } = picture;
  if (written || snapshot.look !== undefined || layoutEntry(snapshot)?.itemLook?.(snapshot) !== 'icon-top') return false;
  const ids = new Set([...later.title, ...(later.main ? [later.main] : []), ...later.items].map(({ id }) => id));
  const resting = new Set(later.rest.map(({ label }) => label.toLowerCase()));
  return items.some(({ id, isNew, look, item }) => isNew && look === 'icon-top' && (ids.has(id) || resting.has(item.label.toLowerCase())));
}

/** The next picture to try for one that has too little room: the closest before it that was not tried. */
function nextSource(spec: StoryboardSpec, issues: readonly string[], tried: ReadonlySet<string>): { source: string; crowd: string } | undefined {
  const all = castSpec(spec).pictures.flat();
  for (const crowd of crowded(issues)) {
    const at = all.findIndex(({ label }) => label === crowd);
    const later = all[at];
    const source = later && all.slice(0, at).reverse().find((picture) => !tried.has(picture.label) && isSourceOf(picture, later));
    if (source) return { source: source.label, crowd };
  }
  return undefined;
}

function withCards(spec: StoryboardSpec, label: string): StoryboardSpec {
  const pictures = castSpec(spec).pictures;
  return eachSnapshot(spec, (snapshot, scene, index) => (pictures[scene]?.[index]?.label === label ? { ...snapshot, look: 'icon-label' } : snapshot));
}

/** The spec with cards where they make room for what has none. Undefined when the story does not compile with them either. */
export function rowCards(written: StoryboardSpec, found: readonly string[], { issuesOf, isAllowed = () => true }: RowCardsCheck): RowCards | undefined {
  const tried = new Set<string>();
  let [spec, issues] = [written, found];
  let places: string[] = [];
  let trials = 0;
  while (trials < MAX_TRIALS) {
    const next = nextSource(spec, issues, tried);
    if (!next) return undefined;
    tried.add(next.source);
    const changed = withCards(spec, next.source);
    if (!isAllowed(changed)) continue;
    trials += 1;
    const left = issuesOf(changed);
    if (left.length > 0 && crowded(left).includes(next.crowd)) continue;
    [spec, issues, places] = [changed, left, [...places, next.source]];
    if (left.length === 0) return { spec, places };
  }
  return undefined;
}

/** The issues, with the look that makes room named in those about room. */
export function withRowAdvice(issues: readonly string[], places: readonly string[]): string[] {
  return issues.map((issue) => (NO_ROOM.test(issue) ? `${issue}; or write look: icon-label in ${places.join(' and ')}` : issue));
}
