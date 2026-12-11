import { describe, expect, it } from 'vitest';
import { MEDIA_QUESTION_SPEC } from '../fixtures/specs';
import { resolveWorldStates } from '../nesting';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import type { ElementState } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';

const ITEMS = ['upload', 'tag', 'search', 'share', 'archive'];
const QUESTION = 'where-do-all-your-media-files-live';

function parsed(text: string): StoryboardSpec {
  const result = parseStoryboardSpec(text);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.spec;
}

function compiled(text: string) {
  const result = compileStoryboardSpec(parsed(text));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result;
}

const middle = (box: ElementState) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
const overlaps = (a: ElementState, b: ElementState) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('regroup-circle', () => {
  const result = compiled(MEDIA_QUESTION_SPEC);
  const snapshots = result.project.story.snapshots;
  const last = snapshots.at(-1)!;
  const world = resolveWorldStates(result.project.story.elements, last.states);

  it('compiles example 2 to three key snapshots, the last one a regroup', () => {
    expect(snapshots.filter((snapshot) => snapshot.kind !== 'interim')).toHaveLength(3);
    expect(result.script.scenes[0]?.steps.at(-1)).toMatchObject({ verb: 'regroup', hub: 'media-library', group: ITEMS, fadeFirst: true, scale: 1.25 });
  });

  it('shows the hub as its icon above its label, without a card', () => {
    const hub = result.project.story.elements.find((element) => element.id === 'media-library');
    expect(hub?.content).toMatchObject({ kind: 'card', variant: 'icon-top', surface: 'none' });
    expect(last.states['media-library']?.opacity).toBe(1);
  });

  it('gives the question a box wide enough for one line, inside the frame', () => {
    const question = snapshots[0]!.states[QUESTION]!;
    const fontWidth = 'Where do all your media files live?'.length * question.height * 0.52 * 0.5;
    expect(question.width).toBeGreaterThan(fontWidth);
    expect(question.x).toBeGreaterThanOrEqual(0);
    expect(question.x + question.width).toBeLessThanOrEqual(1920);
  });

  it('fades the cards and labels in place first, as an interim snapshot with only the icons', () => {
    const fade = snapshots.at(-2)!;
    const before = snapshots.at(-3)!;
    expect(fade.kind).toBe('interim');
    const fadeWorld = resolveWorldStates(result.project.story.elements, fade.states);
    const beforeWorld = resolveWorldStates(result.project.story.elements, before.states);
    for (const id of ITEMS) {
      expect(fadeWorld[id]!.opacity).toBe(0);
      expect(fadeWorld[`${id}-title`]).toMatchObject({ x: beforeWorld[`${id}-title`]!.x, y: beforeWorld[`${id}-title`]!.y, opacity: 0 });
      expect(fadeWorld[`${id}-icon`]).toMatchObject({ x: beforeWorld[`${id}-icon`]!.x, y: beforeWorld[`${id}-icon`]!.y, opacity: 1 });
    }
  });

  it('shows the hub icon larger than the icons on the ring', () => {
    expect(world['media-library-icon']!.width).toBeGreaterThan(world['upload-icon']!.width * 1.2);
  });

  it('keeps each icon, fades the cards and their labels', () => {
    for (const id of ITEMS) {
      expect(last.states[id]?.opacity).toBe(0);
      expect(last.states[`${id}-title`]?.opacity ?? 0).toBe(0);
      expect(last.states[`${id}-icon`]).toMatchObject({ opacity: 1, detached: true });
    }
  });

  it('puts the icons on a ring around the hub, clear of the question and inside the view', () => {
    const hub = world['media-library']!;
    const question = world[QUESTION]!;
    const camera = last.camera!;
    const icons = ITEMS.map((id) => world[`${id}-icon`]!);
    const hubMiddle = middle(hub);
    const ringMiddle = middle({ ...icons[0]!, ...bounds(icons) });
    expect(Math.abs(ringMiddle.x - hubMiddle.x)).toBeLessThan(2);
    expect(question.opacity).toBe(1);
    for (const icon of [...icons, hub]) {
      expect(overlaps(icon, question)).toBe(false);
      expect(icon.y + icon.height).toBeLessThanOrEqual(camera.y + camera.height);
    }
    for (const icon of icons) expect(overlaps(icon, hub)).toBe(false);
    expect(camera.width).toBe(result.project.frame.designWidth);
  });

  it('asks for items shown before and a new hub', () => {
    const fresh = MEDIA_QUESTION_SPEC.replace('- items: Upload, Tag, Search, Share, Archive', '- items: Upload, Tag, Search, Print (printer)');
    const notShown = compileStoryboardSpec(parsed(fresh));
    expect(notShown.issues.join('\n')).toContain('"Print" not shown before');
    const shownHub = MEDIA_QUESTION_SPEC.replace('- main: Media library (library)', '- main: Upload');
    expect(compileStoryboardSpec(parsed(shownHub)).issues.join('\n')).toContain('already on screen');
  });
});

function bounds(boxes: ElementState[]): ElementState {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x, y, width: right - x, height: bottom - y, opacity: 1 };
}
