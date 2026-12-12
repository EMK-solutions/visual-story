import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { resolveWorldStates } from '../nesting';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { textFont } from '../verbs/children';
import { boxOf } from './place-helpers';

/** Each string is one key snapshot: its fields, one per line; the say lines apart by ` / `. */
export function specOf(...snapshots: string[]): StoryboardSpec {
  const field = (line: string): string => (/^\s*say:/.test(line) ? ['- say:', ...line.trim().slice(4).split(' / ').map((each) => `  - ${each.trim()}`)].join('\n') : `- ${line.trim()}`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${snapshots.map((fields, index) => `### Key snapshot: k${index + 1}\n${fields.trim().split('\n').map(field).join('\n')}`).join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

export const issuesOf = (...snapshots: string[]): string[] => compileStoryboardSpec(specOf(...snapshots)).issues;

/** The world boxes of what shows in every key snapshot, and the smallest type of its labels and captions. */
export function keysOf(...snapshots: string[]) {
  const result = compileStoryboardSpec(specOf(...snapshots));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  const { elements, snapshots: stills } = result.project.story;
  const contentOf = (id: string) => elements.find((element) => element.id === id)!.content;
  const keys = stills
    .filter(({ kind }) => kind !== 'interim')
    .map((still) => {
      const shown = Object.fromEntries(Object.entries(resolveWorldStates(elements, still.states)).filter(([, box]) => box.opacity > 0.01));
      const fonts = Object.entries(shown).flatMap(([id, box]) => {
        const content = contentOf(id);
        return content.kind === 'text' ? [textFont(box.height, content.lines)] : [];
      });
      return { shown, smallest: (Math.min(...fonts) * 1920) / (still.camera?.width ?? 1920) };
    });
  return { keys, contentOf, script: result.script, stills, elements, frame: result.project.frame };
}
export type Shown = ReturnType<typeof keysOf>['keys'][number]['shown'];
export const boxesOf = (shown: Shown) => Object.fromEntries(Object.entries(shown).map(([id, box]) => [id, boxOf(box)]));
