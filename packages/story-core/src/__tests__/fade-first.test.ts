import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import type { Element } from '../types';
import { finishStory, openScene, startStory, type StoryDraft } from '../verbs/builder';
import { expandCards } from '../verbs/cards';
import { decompose } from '../verbs/decompose';
import { explain } from '../verbs/explain';
import { FADE_FIRST_HOLD_SECONDS } from '../verbs/fade-first';
import { focus } from '../verbs/focus';
import { start } from '../verbs/start';
import { zoom } from '../verbs/zoom';

const ELEMENTS: Element[] = expandCards([
  { id: 'main', content: { kind: 'icon-label', icon: 'lucide:layers', label: 'Platform' } },
  { id: 'a', content: { kind: 'icon-label', icon: 'lucide:credit-card', label: 'Payments' } },
  { id: 'b', content: { kind: 'icon-label', icon: 'lucide:search', label: 'Search' } },
  { id: 'c', content: { kind: 'icon-label', icon: 'lucide:smartphone', label: 'Mobile' } },
]);

function explained(): StoryDraft {
  const opened = start(openScene(startStory({ id: 'f', elements: ELEMENTS }), 'One'), { show: ['main'], line: 'Platform.' });
  return explain(opened, { main: 'main', children: ['a', 'b', 'c'], layout: 'below', together: true, line: 'Three pillars.' });
}

/** The snapshot before the last one, and the last one, of a finished story. */
function lastTwo(draft: StoryDraft) {
  const project = finishStory(draft);
  const snapshots = project.story.snapshots;
  return { project, fade: snapshots.at(-2)!, end: snapshots.at(-1)! };
}

describe('fade first', () => {
  it('zoom: the others fade in place as a silent interim snapshot, then the camera moves', () => {
    const before = explained();
    const { project, fade, end } = lastTwo(zoom(before, { into: 'a', fadeFirst: true, line: 'Payments.' }));
    expect(fade.kind).toBe('interim');
    expect(fade.camera).toEqual(before.current!.camera);
    for (const id of ['main', 'b', 'c']) {
      expect(fade.states[id]).toMatchObject({ ...before.current!.states[id], opacity: 0 });
    }
    expect(fade.states.a!.opacity).toBe(1);
    expect(end.camera!.width).toBeLessThan(before.current!.camera.width);
    const beats = project.story.scenes[project.story.sceneIds[0]!]!.beats;
    const silent = project.speech.segments.find((segment) => segment.id === beats.at(-2)!.speechSegmentId);
    expect(silent).toMatchObject({ text: '', durationSeconds: FADE_FIRST_HOLD_SECONDS });
  });

  it('zoom: returns to the overview as it was before the fade', () => {
    const before = explained();
    const project = finishStory(zoom(before, { into: 'a', fadeFirst: true, line: 'Payments.', return: { line: 'Back.' } }));
    const beats = project.story.scenes[project.story.sceneIds[0]!]!.beats;
    expect(beats.at(-1)!.snapshotId).toBe(before.current!.snapshotId);
  });

  it('focus: the others fade in place first, then the focused card moves', () => {
    const before = explained();
    const { fade, end } = lastTwo(focus(before, { on: 'a', fadeFirst: true, line: 'Payments first.' }));
    expect(fade.kind).toBe('interim');
    expect(fade.states.a).toEqual(before.current!.states.a);
    for (const id of ['main', 'b', 'c']) expect(fade.states[id]!.opacity).toBe(0);
    expect(end.states.a!.y).toBeLessThan(fade.states.a!.y);
  });

  it('decompose: the others fade first, then the card comes apart', () => {
    const before = explained();
    const { project, fade, end } = lastTwo(decompose(before, { from: 'a', keep: ['icon'], into: 'rail', fadeFirst: true, line: 'Payments.' }));
    expect(fade.kind).toBe('interim');
    expect(fade.states.a!.opacity).toBe(1);
    for (const id of ['main', 'b', 'c']) expect(fade.states[id]!.opacity).toBe(0);
    const world = resolveWorldStates(project.story.elements, end.states);
    expect(world['a-icon']!.opacity).toBe(1);
    expect(end.states.a!.opacity).toBe(0);
  });
});
