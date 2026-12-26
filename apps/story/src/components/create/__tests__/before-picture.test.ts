// @vitest-environment jsdom
import { DEMO_FRAME, KEY_FRAMES_FIXTURES, VERTICAL_FRAME, assembleKeyFrames, type Project } from '@visual-flow/story-core';
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as StageModule from '../../Stage';
import { stageVars } from '../../stage-shape';
import { compareVersions } from '../storyboard-compare';
import { PARCEL_V1, updateVersion } from './parcel-versions';
import { BeforePicture, type BeforePictureProps } from '../BeforePicture';

/** Draws a whole project; of one that is only a frame it says the moment. */
vi.mock('../../Stage', async (importOriginal) => {
  const { Stage } = await importOriginal<typeof StageModule>();
  return { Stage: (props: { project: Project; timeSeconds: number }) => ('story' in props.project ? createElement(Stage, props) : createElement('output', null, String(props.timeSeconds))) };
});

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Only what the picture reads. */
const base = {
  status: 'ready',
  versionId: 'v1',
  board: { project: { frame: VERTICAL_FRAME } },
  comparison: { rows: [{ frameId: 'p3', label: '2.1', title: 'To the door', change: 'changed', left: { seconds: 7.5 } }] },
} as unknown as BeforePictureProps['base'];

describe('BeforePicture', () => {
  it('draws the version before at the moment of the same frame', () => {
    render(createElement(BeforePicture, { base, frameId: 'p3', shownId: 'v2' }));
    expect(screen.getByRole('img', { name: 'Before, v1: Frame 2.1 To the door' }).textContent).toBe('7.5');
  });

  it('keeps the shape of its own version over a picture of another one', () => {
    render(createElement('div', { style: stageVars(DEMO_FRAME) }, createElement(BeforePicture, { base, frameId: 'p3', shownId: 'v2' })));
    const picture = screen.getByRole('img');
    expect(picture.className).toBe('before-picture');
    expect(picture.style.getPropertyValue('--stage-ratio')).toBe('9 / 16');
    expect(picture.parentElement?.classList.contains('before-room')).toBe(true);
  });
});

describe('BeforePicture of an update with a speaker', () => {
  type Json = Record<string, unknown>;
  const { parcel } = KEY_FRAMES_FIXTURES;

  /** The parcel with the speaker alone in p1 and beside the animation in p2. */
  function staged(title: string) {
    const answer = parcel.answer as Json;
    const [first, second, ...others] = answer.snapshots as Json[];
    const contents = { ...(second?.contents as Json), header: { ids: ['title'] } };
    const p2 = { ...second, title, contents, staging: { kind: 'beside', side: 'left' }, hint: { moves: ['build'], text: 'The warehouse and the parcel arrive.', keeps: [] } };
    const text = { ...answer, snapshots: [{ id: first?.id, title: 'Good morning', staging: { kind: 'speaker' } }, p2, ...others] };
    const { project, faults } = assembleKeyFrames(text, parcel.segments, 'parcel');
    if (project === null) throw new Error(faults.join('\n'));
    return { project, answer: JSON.stringify(text) };
  }

  /** What is drawn of a frame before the update: the animation's place and the speaker's. */
  function drawn(frameId: string) {
    const before = { version: PARCEL_V1, ...staged('A parcel leaves the shelf') };
    const comparison = compareVersions(before, { version: updateVersion(), ...staged('Packed') });
    const held = { status: 'ready', versionId: 'v1', board: { project: before.project }, comparison } as unknown as BeforePictureProps['base'];
    render(createElement(BeforePicture, { base: held, frameId, shownId: 'v2' }));
    const sizeOf = (id: string) => screen.queryByTestId(id)?.style.width;
    return { name: screen.getAllByRole('img')[0]?.getAttribute('aria-label'), viewport: sizeOf('viewport'), speaker: sizeOf('speaker') };
  }

  it('draws the speaker beside the animation as in the version before', () => {
    expect(drawn('p2')).toEqual({ name: 'Before, v1: Frame 1.2 Packed', viewport: '1152px', speaker: '768px' });
  });

  it('draws the speaker alone', () => {
    expect(drawn('p1')).toMatchObject({ name: 'Before, v1: Frame 1.1 Good morning', speaker: '1920px' });
  });
});
