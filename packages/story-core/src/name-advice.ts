import { cameraOrFrame } from './camera';
import { resolveWorldStates } from './nesting';
import type { Project, Snapshot } from './types';

/** How many names of regions one picture can carry. `codeWeight`: what a name of two letters counts for. */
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
  /** Names on this picture at full strength. */
  fullNames: number;
  /** Names of one or two letters, at full strength. */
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
const SPLIT_PICTURE: NameSuggestion = { kind: 'split-picture', text: 'Split it into two pictures.' };

/** The words of the names that are read on a still: in view and at full strength. */
function shownNames({ story, frame }: Project, still: Snapshot): string[] {
  const nameIds = new Set(story.elements.flatMap(({ content }) => (content.kind === 'region' && content.nameId !== undefined ? [content.nameId] : [])));
  if (nameIds.size === 0) return [];
  const world = resolveWorldStates(story.elements, still.states);
  const view = cameraOrFrame(frame, still.camera);
  return story.elements.flatMap(({ id, content }) => {
    const box = world[id];
    if (!nameIds.has(id) || content.kind !== 'text' || !box || box.opacity < FULL_STRENGTH) return [];
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const isInView = x >= view.x && x <= view.x + view.width && y >= view.y && y <= view.y + view.height;
    return isInView ? [content.text] : [];
  });
}

/**
 * The key pictures that show more names of countries or regions at once than an audience
 * can take in. Report only: no validation, verb or build reads it.
 */
export function nameAdvice(project: Project): NameAdvice[] {
  return project.story.snapshots
    .filter(({ kind }) => kind !== 'interim')
    .flatMap((still): NameAdvice[] => {
      const names = shownNames(project, still);
      const codes = names.filter((name) => [...name.trim()].length <= CODE_LETTERS).length;
      const fullNames = names.length - codes;
      const count = fullNames + codes * NAME_LIMITS.codeWeight;
      if (count <= NAME_LIMITS.most) return [];
      const most = fullNames === 0 ? `keep to ${NAME_LIMITS.most / NAME_LIMITS.codeWeight} two-letter names` : `keep to ${NAME_LIMITS.most}${codes > 0 ? ' (a two-letter name counts half)' : ''}, and ${NAME_LIMITS.ideal} or fewer is best`;
      return [
        {
          snapshotId: still.id,
          fullNames,
          codes,
          count,
          message: `The picture "${still.title}" shows ${names.length} names on the map at once. That is more than people can take in: ${most}.`,
          suggestions: [NAME_FEWER, ...(fullNames > 0 ? [USE_CODES] : []), DIM_OTHERS, SPLIT_PICTURE],
        },
      ];
    });
}
