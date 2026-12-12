import { describe, expect, it } from 'vitest';
import { offFrameConnectors, pictureIssues } from '../lint';
import { parseStoryboardSpec } from '../storyboard-spec';
import { resolveWorldStates } from '../nesting';
import { keySnapshotGroups, storylineOutline } from '../outline';
import type { Project } from '../types';
import { textFont } from '../verbs/children';
import { compileStoryboardSpec } from '../verbs/from-spec';
import type { StoryScript } from '../verbs/script';
import { castSpec, type CastPicture } from '../verbs/spec-cast';
import { REPLAY_CASES } from '../fixtures/replay-specs';

const layoutsOf = ({ scenes }: StoryScript): string => scenes.flatMap(({ steps }) => steps.map((step) => (step.verb === 'place' ? (step.picture.body?.layout ?? 'title') : step.verb))).join(', ');

const VISIBLE = 0.01;
const BRIGHT = 0.99;

/** One line per key snapshot: its smallest type in pixels of the frame, the looks of its items, and how many elements are dim. */
function measured(project: Project, pictures: readonly CastPicture[]): string[] {
  const { elements, snapshots } = project.story;
  const stills = storylineOutline(project).scenes.flatMap((scene) => keySnapshotGroups(scene)).map(({ key }) => snapshots.find(({ id }) => id === key.snapshotId)!);
  return stills.map((still, index) => {
    const picture = pictures[index]!;
    const world = resolveWorldStates(elements, still.states);
    const shown = elements.filter(({ id }) => (world[id]?.opacity ?? 0) > VISIBLE);
    const fonts = shown.flatMap(({ id, content }) => (content.kind === 'text' ? [textFont(world[id]!.height, content.lines)] : []));
    const zoom = project.frame.designWidth / (still.camera?.width ?? project.frame.designWidth);
    const type = fonts.length > 0 ? `${Math.round(Math.min(...fonts) * zoom)} px` : 'no words';
    const looks = [...new Set((picture.again ?? picture).items.map(({ look }) => look))].join(' and ') || 'no items';
    const dim = shown.filter(({ id, parentId, content }) => parentId === undefined && content.kind !== 'connector' && world[id]!.opacity < BRIGHT).length;
    return `${picture.label}: ${type}, ${looks}, ${dim} dim`;
  });
}

describe('the specs of the KL6 test round', () => {
  it('are all there', () => {
    expect(REPLAY_CASES).toHaveLength(70);
    expect(new Set(REPLAY_CASES.map(({ id }) => id)).size).toBe(70);
  });

  it.each(REPLAY_CASES.map((each) => [each.id, each] as const))('%s compiles as its brief expects, with nothing overlapping, cut off or off the frame', (_id, { spec, expected }) => {
    const parsed = parseStoryboardSpec(spec);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    const result = compileStoryboardSpec(parsed.spec);
    if (!result.ok) throw new Error(result.issues.join('\n'));
    expect(layoutsOf(result.script)).toBe(expected);
    const { story, frame } = result.project;
    expect(story.snapshots.flatMap((still) => pictureIssues(story.elements, still, frame))).toEqual([]);
    expect(offFrameConnectors(result.project)).toEqual([]);
  });

  // A change here is a change of the pictures: look at them, then update with `vitest run replay -u`.
  it.each(REPLAY_CASES.map((each) => [each.id, each] as const))('%s has its type sizes, looks and dim elements', (_id, { spec }) => {
    const parsed = parseStoryboardSpec(spec);
    if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
    const result = compileStoryboardSpec(parsed.spec);
    if (!result.ok) throw new Error(result.issues.join('\n'));
    expect(measured(result.project, castSpec(parsed.spec).pictures.flat())).toMatchSnapshot();
  });
});
