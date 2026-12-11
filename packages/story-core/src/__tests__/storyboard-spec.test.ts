import { describe, expect, it } from 'vitest';
import { MEDIA_LIBRARY_SPEC, PLATFORM_SPEC } from '../fixtures/specs';
import { keySnapshotGroups, storylineOutline } from '../outline';
import { PATTERNS, patternCatalogueText } from '../patterns/catalogue';
import { formatStoryboardSpec, parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { validateProject } from '../validate';
import { compileStoryboardSpec } from '../verbs/from-spec';

function parsed(text: string): StoryboardSpec {
  const result = parseStoryboardSpec(text);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.spec;
}

const edit = (text: string, from: string, to: string) => {
  expect(text).toContain(from);
  return text.replace(from, to);
};

describe('storyboard spec text', () => {
  it('reads scenes, key snapshots and their fields', () => {
    const spec = parsed(MEDIA_LIBRARY_SPEC);
    expect(spec).toMatchObject({ title: 'AI Media Library', style: 'informal', lengthSeconds: 45 });
    expect(spec.scenes.map((scene) => scene.snapshots.map((snapshot) => snapshot.pattern))).toEqual([
      ['intro', 'title-and-columns'],
      ['rail-detail'],
    ]);
    const columns = spec.scenes[0]?.snapshots[1];
    expect(columns?.columns?.map((column) => column.map((item) => item.label))).toEqual([
      ['Face detection', 'Search'],
      ['Analysis', 'Data extraction'],
    ]);
    expect(columns).toMatchObject({ size: 'large', name: 'capabilities' });
    expect(columns?.say).toHaveLength(4);
  });

  it('formats back to text that reads as the same spec', () => {
    for (const text of [MEDIA_LIBRARY_SPEC, PLATFORM_SPEC]) {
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
    for (const text of [MEDIA_LIBRARY_SPEC, PLATFORM_SPEC]) {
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
    expect(overview?.map((group) => group.interim.length)).toEqual([0, 3]);
    // The fade-first interim, the rail move and the first two items lead to the face-detection key snapshot.
    expect(face?.map((group) => group.interim.length)).toEqual([4]);
  });

  it('keeps title-and-columns free of lines and hub-and-spoke with lines', () => {
    const media = compileStoryboardSpec(parsed(MEDIA_LIBRARY_SPEC));
    const platform = compileStoryboardSpec(parsed(PLATFORM_SPEC));
    if (!media.ok || !platform.ok) throw new Error('did not compile');
    expect(media.script.scenes[0]?.steps[0]).toMatchObject({ verb: 'explain', layout: 'columns', split: 2, mainAt: 'top', connect: false });
    expect(platform.script.scenes[0]?.steps[0]).toMatchObject({ verb: 'explain', layout: 'around', connect: true, together: true });
  });

  it('keeps the view at reading scale: a hero hub ring and a later-scene grid do not zoom out', () => {
    const text = `${PLATFORM_SPEC.replace('- reveal: together\n- say: Payments, search and mobile.', '- size: large\n- say:\n  - Payments.\n  - Search.\n  - Mobile.')}
## Goals
### Key snapshot: goals
- pattern: grid-catalogue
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
    expect(last.states.platform?.opacity).toBe(0);
    expect(result.script.scenes[1]?.steps[0]).toMatchObject({ verb: 'grow', clear: true });
  });

  it('names the key snapshot behind each issue', () => {
    const wrongLines = compileStoryboardSpec(parsed(edit(MEDIA_LIBRARY_SPEC, '  - And it pulls out the data you need.\n', '')));
    expect(wrongLines.issues).toContain('1.2 (title-and-columns): 3 say lines; it needs 4: one line per item, or one line with reveal together');
    const notShown = compileStoryboardSpec(parsed(edit(PLATFORM_SPEC, '- main: Payments\n', '- main: Billing\n')));
    expect(notShown.issues.join()).toMatch(/1\.3 \(zoom-into\): "Billing" is not on screen yet/);
    const noIntro = compileStoryboardSpec(parsed(edit(PLATFORM_SPEC, '- pattern: intro', '- pattern: grid-catalogue')));
    expect(noIntro.issues.join()).toMatch(/1\.1: the story opens with an intro key snapshot/);
  });

  it('asks for one key snapshot per build-up when items are listed again', () => {
    const again = `### Key snapshot: more
- pattern: hub-and-spoke
- main: Platform
- items: Payments (wallet), Billing (receipt)
- say:
  - Payments again.
  - And billing.
`;
    const text = edit(PLATFORM_SPEC, '### Key snapshot: payments\n', `${again}### Key snapshot: payments\n`);
    const result = compileStoryboardSpec(parsed(text));
    expect(result.issues.join()).toMatch(/1\.3 \(hub-and-spoke\): "Payments" was already shown in 1\.2\. List items once/);
  });

  it('reports a pattern that is not supported yet, and an unknown one', () => {
    const later = compileStoryboardSpec(parsed(edit(PLATFORM_SPEC, '- pattern: hub-and-spoke', '- pattern: boxes-side-by-side')));
    expect(later.issues.join()).toMatch(/boxes-side-by-side" is not supported yet \(it arrives with KS4\)/);
    const unknown = compileStoryboardSpec(parsed(edit(PLATFORM_SPEC, '- pattern: hub-and-spoke', '- pattern: spiral')));
    expect(unknown.issues.join()).toMatch(/pattern "spiral" is not one of intro, title-and-columns/);
  });

  it('checks icons when given a check', () => {
    const result = compileStoryboardSpec(parsed(PLATFORM_SPEC), { isKnownIcon: (icon) => icon !== 'lucide:undo-2' });
    expect(result.issues).toEqual(['1.3: icon "undo-2" of "Refunds" does not exist']);
  });
});

describe('pattern catalogue', () => {
  it('lists every pattern with its rules, and examples for the supported ones', () => {
    const text = patternCatalogueText();
    for (const pattern of PATTERNS) {
      expect(text).toContain(`### ${pattern.name}`);
      if (pattern.supported) expect(text).toContain(pattern.example);
    }
  });
});
