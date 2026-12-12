import { describe, expect, it } from 'vitest';
import { APP_BOXES_SPEC, APP_CONTAINERS_SPEC, MEDIA_LIBRARY_SPEC, MEDIA_QUESTION_SPEC, PLATFORM_SPEC } from '../fixtures/specs';
import { isStrokeContent } from '../kinds';
import { keySnapshotGroups, storylineOutline } from '../outline';
import { formatStoryboardSpec, parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import type { Project } from '../types';
import { validateProject } from '../validate';
import { compileStoryboardSpec } from '../verbs/from-spec';

function parsed(text: string): StoryboardSpec {
  const result = parseStoryboardSpec(text);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.spec;
}

const ALL = [MEDIA_LIBRARY_SPEC, PLATFORM_SPEC, MEDIA_QUESTION_SPEC, APP_BOXES_SPEC, APP_CONTAINERS_SPEC];

const edit = (text: string, from: string, to: string) => {
  expect(text).toContain(from);
  return text.replace(from, to);
};

describe('storyboard spec text', () => {
  it('reads scenes, key snapshots and their fields', () => {
    const spec = parsed(MEDIA_LIBRARY_SPEC);
    expect(spec).toMatchObject({ title: 'AI Media Library', style: 'informal', lengthSeconds: 45 });
    expect(spec.scenes.map((scene) => scene.snapshots.map((snapshot) => snapshot.layout))).toEqual([
      ['center', 'columns'],
      ['sidebar'],
    ]);
    const columns = spec.scenes[0]?.snapshots[1];
    expect(columns?.columns?.map((column) => column.map((item) => item.label))).toEqual([
      ['Face detection', 'Search'],
      ['Analysis', 'Data extraction'],
    ]);
    expect(columns).toMatchObject({ size: 'large', name: 'capabilities', title: [{ label: 'AI Media Library' }] });
    expect(columns?.say).toHaveLength(4);
  });

  it('formats back to text that reads as the same spec', () => {
    for (const text of ALL) {
      const spec = parsed(text);
      expect(parsed(formatStoryboardSpec(spec))).toEqual(spec);
    }
  });

  it('takes several fields on one line and reports unknown values', () => {
    const spec = parsed(edit(PLATFORM_SPEC, '- reveal: together', '- reveal: one by one · lines: no · size: small'));
    expect(spec.scenes[0]?.snapshots[1]).toMatchObject({ reveal: 'one-by-one', lines: false, size: 'small' });
    const bad = parseStoryboardSpec(edit(PLATFORM_SPEC, '- reveal: together', '- reveal: sideways'));
    expect(bad.ok).toBe(false);
    expect(bad.ok ? [] : bad.issues.join()).toMatch(/reveal "sideways"/);
  });
});

describe('compileStoryboardSpec', () => {
  it('compiles each spec key snapshot to exactly one key snapshot, and the story plays', () => {
    for (const text of ALL) {
      const spec = parsed(text);
      const result = compileStoryboardSpec(spec);
      expect(result.issues).toEqual([]);
      if (!result.ok) return;
      expect(validateProject(result.project).ok).toBe(true);
      const keys = storylineOutline(result.project).scenes.map((scene) => keySnapshotGroups(scene).length);
      expect(keys).toEqual(spec.scenes.map((scene) => scene.snapshots.length));
    }
  });

  it('derives interim snapshots from a one-by-one reveal', () => {
    const result = compileStoryboardSpec(parsed(MEDIA_LIBRARY_SPEC));
    if (!result.ok) throw new Error(result.issues.join('\n'));
    const [overview, face] = storylineOutline(result.project).scenes.map(keySnapshotGroups);
    // The opening card settling as the title, then the first three items, lead to the capabilities key snapshot.
    expect(overview?.map((group) => group.interim.length)).toEqual([0, 4]);
    // The zoom with its line, the label going so the icon stands alone, then the first two items, lead to the face-detection key snapshot.
    expect(face?.map((group) => group.interim.length)).toEqual([4]);
  });

  it('draws lines in a ring only, and shows each picture with one place step', () => {
    const media = compileStoryboardSpec(parsed(MEDIA_LIBRARY_SPEC));
    const platform = compileStoryboardSpec(parsed(PLATFORM_SPEC));
    if (!media.ok || !platform.ok) throw new Error('did not compile');
    expect(media.script.scenes[0]?.steps).toHaveLength(2);
    expect(media.script.scenes[0]?.steps[1]).toMatchObject({ verb: 'place', reveal: 'one-by-one', picture: { title: { items: ['ai-media-library'] }, body: { layout: 'columns' } } });
    expect(platform.script.scenes[0]?.steps[1]).toMatchObject({ verb: 'place', reveal: 'together', picture: { body: { layout: 'ring', main: 'platform' } } });
    const strokes = (project: Project) => project.story.elements.filter((element) => isStrokeContent(element.content)).length;
    expect(strokes(media.project)).toBe(0);
    expect(strokes(platform.project)).toBe(3);
  });

  it('keeps the view at reading scale: a large ring and a later-scene grid do not zoom out', () => {
    const text = `${edit(PLATFORM_SPEC, '- reveal: together\n- say: Payments, search and mobile.', '- size: large\n- say:\n  - Payments.\n  - Search.\n  - Mobile.')}
## Goals
### Key snapshot: goals
- layout: grid
- items: Launch in EU (globe), Faster refunds (clock), New app (smartphone), Search v2 (search)
- say:
  - One.
  - Two.
  - Three.
  - Four.
`;
    const result = compileStoryboardSpec(parsed(text));
    if (!result.ok) throw new Error(result.issues.join('\n'));
    const widths = result.project.story.snapshots.map((snapshot) => snapshot.camera?.width);
    expect(Math.max(...widths.map((width) => width ?? 0))).toBeLessThanOrEqual(result.project.frame.designWidth);
    const last = result.project.story.snapshots.at(-1)!;
    expect(last.states.platform?.opacity ?? 0).toBe(0);
  });

  it('names the key snapshot behind each issue', () => {
    const wrongLines = compileStoryboardSpec(parsed(edit(MEDIA_LIBRARY_SPEC, '  - And it pulls out the data you need.\n', '')));
    expect(wrongLines.issues).toEqual([
      '1.2 (columns): 3 say lines for 4 new items; write a short spoken sentence about each, in this order: "Face detection", "Search", "Analysis", "Data extraction"',
    ]);
    const notShown = compileStoryboardSpec(parsed(edit(PLATFORM_SPEC, '- via: zoom into Payments\n', '- via: zoom into Billing\n')));
    expect(notShown.issues).toContain('1.3: via: "Billing" is not on screen; zoom into one of: Platform, Payments, Search, Mobile');
  });

  it('takes items listed again as the ones on screen, and asks for lines for the new ones only', () => {
    const again = `### Key snapshot: more
- layout: ring
- main: Platform
- items: Payments, Billing (receipt)
- say:
  - Payments again.
  - And billing.
`;
    const text = edit(PLATFORM_SPEC, '### Key snapshot: payments\n', `${again}### Key snapshot: payments\n`);
    expect(compileStoryboardSpec(parsed(text)).issues).toEqual(['1.3 (ring): 2 say lines for 1 new item; write a short spoken sentence about "Billing". "Payments" is already on screen and gets no line']);
    expect(compileStoryboardSpec(parsed(edit(text, '  - Payments again.\n', ''))).issues).toEqual([]);
  });

  it('checks icons when given a check', () => {
    const result = compileStoryboardSpec(parsed(PLATFORM_SPEC), { isKnownIcon: (icon) => icon !== 'lucide:undo-2' });
    expect(result.issues).toEqual(['1.3: icon "undo-2" of "Refunds" does not exist']);
  });
});
