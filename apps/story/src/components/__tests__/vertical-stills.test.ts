// @vitest-environment jsdom
import { storylineOutline, type Project } from '@visual-flow/story-core';
import { cleanup, render, screen } from '@testing-library/react';
import { createElement, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeyFrame } from '@/lib/key-frame-types';
import { AllFrames } from '../create/AllFrames';
import type { CreateSceneRow } from '../create/create-scenes';
import { CreateSceneItem } from '../create/CreateSceneItem';
import { FrameBand } from '../create/FrameBand';
import type { BoardStates } from '../create/frame-states';
import { FrameStill } from '../create/FrameStill';
import { plainEntries, type BandEntry } from '../create/review-scenes';
import { ScenePlaceView } from '../create/ScenePlaceView';
import { sheetOfVersion, storyboardView } from '../create/storyboard-view';
import { KeyFrameRail } from '../KeyFrameRail';
import { KeyStills } from '../lab/gallery/KeyStills';
import { StillLightbox } from '../lab/gallery/StillLightbox';
import { FrameCard } from '../review/FrameCard';
import { speakerStory } from '../speaker-demos';
import { Stage } from '../Stage';

const loaded = vi.hoisted(() => ({ project: null as unknown }));
vi.mock('../review/use-source-project', () => ({ useSourceProject: () => ({ project: loaded.project }) }));

const WIDE = speakerStory('speaker-over-camera');
const TALL = speakerStory('speaker-vertical');
const NOTHING = () => undefined;
const STATES: BoardStates = { frames: new Map(), sceneNotes: new Map() };
const PLACE: BandEntry = { kind: 'place', place: { sceneId: 'later', title: 'Later', first: 'One more thing.' } };

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const viewOfStory = (project: Project) => storyboardView(project, sheetOfVersion(project, null));
const entriesOf = (project: Project): BandEntry[] => [...plainEntries(viewOfStory(project)), PLACE];
const ratioOf = (element: Element | null | undefined) => (element as HTMLElement | null | undefined)?.style.getPropertyValue('--stage-ratio');
/** The first box that holds a still. */
const still = (root: ParentNode = document) => root.querySelector('.storyboard-still') as HTMLElement;
const draw = (element: ReactElement) => render(element).container;

describe('the rail of the player', () => {
  const show = (project: Project) => draw(createElement(KeyFrameRail, { project, stops: storylineOutline(project).stops.slice(0, 1), timeOf: () => 1, currentIndex: 0, onPick: NOTHING }));
  it.each([
    ['16:9', WIDE, 'w-36', '16 / 9'],
    ['9:16', TALL, 'w-24', '9 / 16'],
  ])('%s', (_, project, width, ratio) => {
    show(project);
    expect(screen.getByRole('listitem').classList.contains(width)).toBe(true);
    expect(still().classList.contains('still-shape')).toBe(true);
    expect(ratioOf(still())).toBe(ratio);
  });
});

describe('the band of the review', () => {
  const show = (project: Project) =>
    draw(
      createElement(FrameBand, {
        project, view: viewOfStory(project), entries: entriesOf(project), states: STATES, frameId: null, placeId: null, selectedSceneId: null,
        layout: 'one', onLayout: NOTHING, onOpen: NOTHING, onPlace: NOTHING,
      }),
    );
  const placeBox = () => screen.getByRole('button', { name: /^Scene Later/ }).querySelector('.still-shape') as HTMLElement;

  it('gives a wide still the width of its tile', () => {
    show(WIDE);
    for (const box of [still(), placeBox()]) expect([box.classList.contains('still-shape'), box.classList.contains('w-full'), box.classList.contains('w-2/3')]).toEqual([true, true, false]);
  });

  it('gives a vertical one two thirds of it, centred', () => {
    show(TALL);
    for (const box of [still(), placeBox()]) expect([box.classList.contains('still-shape'), box.classList.contains('mx-auto'), box.classList.contains('w-2/3')]).toEqual([true, true, true]);
  });
});

describe('all frames of the review', () => {
  it.each([
    ['16:9', WIDE, '14rem', '9rem'],
    ['9:16', TALL, '9rem', '14rem'],
  ])('%s', (_, project, column, other) => {
    const root = draw(createElement(AllFrames, { project, entries: entriesOf(project), states: STATES, frameId: null, onOpen: NOTHING, onPlace: NOTHING }));
    const grids = [...root.querySelectorAll('.grid')];
    expect(grids.length).toBeGreaterThan(1);
    for (const grid of grids) {
      expect(grid.className).toContain(`minmax(${column},1fr)`);
      expect(grid.className).not.toContain(`minmax(${other},1fr)`);
    }
    for (const box of root.querySelectorAll('.still-shape')) expect(box.classList.contains('w-full')).toBe(true);
  });
});

it('gives the place of a scene without key frames the shape of the story, with room for its words when that is narrow', () => {
  const boxOf = (isPortrait: boolean) => {
    const root = draw(createElement(ScenePlaceView, { place: { sceneId: 'later', title: 'Later', first: '' }, isPortrait, onCreate: NOTHING, onEdit: NOTHING }));
    return root.querySelector('.review-picture:has(> .still-shape)')?.className;
  };
  expect(boxOf(false)?.trim()).toBe('review-picture');
  expect(boxOf(true)).toContain('min-w-[min(100cqw,18rem)]');
});

describe('the scenes of Create', () => {
  const show = (project: Project | null) => {
    const [made] = project === null ? [] : viewOfStory(project).scenes;
    const row: CreateSceneRow = { sceneId: 's', number: 1, title: 'Scene 1', first: 'Words.', made: made ?? null, status: null };
    return still(draw(createElement(CreateSceneItem, { row, still: project, status: 'ready', isTicked: false, onTick: NOTHING })));
  };

  it('fills the column with a wide still, and with the empty place before it', () => {
    const box = show(WIDE);
    expect([box.classList.contains('still-shape'), box.classList.contains('w-full'), ratioOf(box)]).toEqual([true, true, '16 / 9']);
    cleanup();
    expect(show(null).classList.contains('w-full')).toBe(true);
  });

  it('gives a vertical one half of the column, centred', () => {
    const box = show(TALL);
    expect([box.classList.contains('mx-auto'), box.classList.contains('w-1/2'), ratioOf(box)]).toEqual([true, true, '9 / 16']);
  });
});

it('limits a vertical still of Compare and of the building blocks', () => {
  const box = (project: Project) => still(draw(createElement(FrameStill, { project, seconds: 1, label: 'Still' })));
  expect(box(WIDE).classList.contains('max-w-72')).toBe(false);
  cleanup();
  // `w-full`: a grid would shrink a centred box to its content, which has no width of its own.
  expect([...box(TALL).classList]).toEqual(expect.arrayContaining(['mx-auto', 'w-full', 'max-w-72']));
});

it('stands a vertical still in the 16:9 card of the key-frames page', () => {
  const frame = { id: 'f', sourceKey: 'demo:x', title: 'A frame', timeSeconds: 1 } as KeyFrame;
  const box = (project: Project) => {
    loaded.project = project;
    return still(draw(createElement(FrameCard, { frame, source: undefined, state: 'unmarked', selected: false, onSelect: NOTHING, onOpen: NOTHING })));
  };
  const wide = box(WIDE);
  expect([wide.classList.contains('aspect-video'), wide.classList.contains('still-fit'), wide.className.includes('!w-full')]).toEqual([true, false, true]);
  cleanup();
  // The utility would win over the width of `.still-fit`: an important rule in a layer beats one outside.
  const tall = box(TALL);
  expect([tall.classList.contains('aspect-video'), tall.classList.contains('still-fit'), tall.className.includes('!w-full')]).toEqual([true, true, false]);
});

it('gives vertical stills of the gallery narrower columns', () => {
  const columns = (project: Project) => (draw(createElement(KeyStills, { project })).querySelector('ol') as HTMLElement).style.gridTemplateColumns;
  expect(columns(WIDE)).toContain('240px');
  cleanup();
  expect(columns(TALL)).toContain('140px');
});

describe('the lightbox', () => {
  const show = (project: Project) => {
    draw(createElement(StillLightbox, { project, stills: [{ id: 'a', label: 'One', time: 1 }], index: 0, onChange: NOTHING }));
    const box = screen.getByRole('dialog');
    const [head, picture] = [...box.children];
    return { box, head: head?.className ?? '', picture: picture?.className ?? '' };
  };
  it.each([
    ['16:9', WIDE, '16 / 9', false],
    ['9:16', TALL, '9 / 16', true],
  ])('%s', (_, project, ratio, hasWideHead) => {
    const { box, head, picture } = show(project);
    expect(ratioOf(box)).toBe(ratio);
    for (const part of [head, picture]) expect(part).toContain('(100vh-9rem)*var(--stage-ratio)');
    expect(head.includes('min-w-[min(28rem,100%)]')).toBe(hasWideHead);
  });
});

it('draws a stage of its own shape in every tile', () => {
  expect(ratioOf(draw(createElement(Stage, { project: TALL, timeSeconds: 1 })).querySelector('.stage-frame'))).toBe('9 / 16');
});
