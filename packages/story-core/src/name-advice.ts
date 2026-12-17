import { cameraOrFrame } from './camera';
import { seenBoxes } from './maps/tilt';
import { resolveWorldStates } from './nesting';
import type { Project, Snapshot } from './types';

/** How many names of regions and markers one picture can carry. `codeWeight`: what a region's name of two letters counts for. */
export const NAME_LIMITS = { ideal: 3, most: 5, codeWeight: 0.5 } as const;

/** Fainter than this, a name has stepped back and is not read with the others. */
const FULL_STRENGTH = 0.9;
const CODE_LETTERS = 2;

export interface NameSuggestion {
  kind: 'name-fewer' | 'use-codes' | 'dim-others' | 'split-picture';
  text: string;
}

/** Advice for the author about one picture. It is never an error: nothing is refused or redone because of it. */
export interface NameAdvice {
  snapshotId: string;
  /** Names on this picture at full strength, those of markers among them. */
  fullNames: number;
  /** How many of the full names belong to markers. A short one counts in full: a city has no code. */
  markers: number;
  /** Names of regions of one or two letters, at full strength. */
  codes: number;
  /** What they count for together, against `NAME_LIMITS.most`. */
  count: number;
  /** For the author, in one sentence. */
  message: string;
  suggestions: NameSuggestion[];
}

const NAME_FEWER: NameSuggestion = { kind: 'name-fewer', text: 'Name only the countries you are talking about; the others can be lit without a name.' };
const USE_CODES: NameSuggestion = { kind: 'use-codes', text: 'Use two-letter names, such as FR and DE; they count half.' };
const DIM_OTHERS: NameSuggestion = { kind: 'dim-others', text: 'Let the countries you have already talked about step back.' };
const NAME_FEWER_PLACES: NameSuggestion = { kind: 'name-fewer', text: 'Name only the countries and markers you are talking about; the others can show without a name.' };
const DIM_OTHER_PLACES: NameSuggestion = { kind: 'dim-others', text: 'Let the countries and markers you have already talked about step back.' };
const SPLIT_PICTURE: NameSuggestion = { kind: 'split-picture', text: 'Split it into two pictures.' };

interface ShownName {
  words: string;
  isOfMarker: boolean;
}

/** The names that are read on a still: in view and at full strength. */
function shownNames({ story, frame }: Project, still: Snapshot): ShownName[] {
  const nameOwners = new Map(story.elements.flatMap(({ content }) => ((content.kind === 'map-region' || content.kind === 'marker') && content.nameId !== undefined ? [[content.nameId, content.kind] as const] : [])));
  if (nameOwners.size === 0) return [];
  const view = cameraOrFrame(frame, still.camera);
  const world = seenBoxes(story.elements, resolveWorldStates(story.elements, still.states), view, frame);
  return story.elements.flatMap(({ id, content }) => {
    const box = world[id];
    const owner = nameOwners.get(id);
    if (owner === undefined || content.kind !== 'text' || !box || box.opacity < FULL_STRENGTH) return [];
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const isInView = x >= view.x && x <= view.x + view.width && y >= view.y && y <= view.y + view.height;
    return isInView ? [{ words: content.text, isOfMarker: owner === 'marker' }] : [];
  });
}

/**
 * The key pictures that show more names of countries, regions or markers at once than an audience
 * can take in. Report only: no validation, verb or build reads it.
 */
export function nameAdvice(project: Project): NameAdvice[] {
  return project.story.snapshots
    .filter(({ kind }) => kind !== 'interim')
    .flatMap((still): NameAdvice[] => {
      const names = shownNames(project, still);
      const markers = names.filter(({ isOfMarker }) => isOfMarker).length;
      const codes = names.filter(({ words, isOfMarker }) => !isOfMarker && [...words.trim()].length <= CODE_LETTERS).length;
      const fullNames = names.length - codes;
      const count = fullNames + codes * NAME_LIMITS.codeWeight;
      if (count <= NAME_LIMITS.most) return [];
      const most = fullNames === 0 ? `keep to ${NAME_LIMITS.most / NAME_LIMITS.codeWeight} two-letter names` : `keep to ${NAME_LIMITS.most}${codes > 0 ? ' (a two-letter name counts half)' : ''}, and ${NAME_LIMITS.ideal} or fewer is best`;
      return [
        {
          snapshotId: still.id,
          fullNames,
          markers,
          codes,
          count,
          message: `The picture "${still.title}" shows ${names.length} names ${markers > 0 ? 'of countries and markers ' : ''}on the map at once. That is more than people can take in: ${most}.`,
          suggestions: [markers > 0 ? NAME_FEWER_PLACES : NAME_FEWER, ...(fullNames > markers ? [USE_CODES] : []), markers > 0 ? DIM_OTHER_PLACES : DIM_OTHERS, SPLIT_PICTURE],
        },
      ];
    });
}
