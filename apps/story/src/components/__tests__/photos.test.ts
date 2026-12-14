// @vitest-environment jsdom
import { compileScript, type Project, type RegionPaint } from '@visual-flow/story-core';
import { act, cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { arePhotosLoading, photoAddress, projectPhotos, readyPhoto, requestPhotos } from '../photos';
import { Stage } from '../Stage';
import { asked, fakeImages, late } from './photo-helpers';

// The outlines are there at once: these tests are about the photos.
vi.mock('@visual-flow/story-maps', async (importOriginal) => {
  const square = 'M0 0L9 0L9 9Z';
  const outlines = { land: square, regions: { CH: square, FR: square }, borders: [] };
  return { ...(await importOriginal<typeof import('@visual-flow/story-maps')>()), outlinesOf: () => outlines, bordersOf: () => square, sharedBorders: () => square };
});

// What is loaded stays loaded, so every test has files of its own.
const story = (...regions: Array<string | { code: string; photo: string }>): Project =>
  compileScript({
    id: 'photos',
    elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions } }],
    start: { show: ['europe'], line: 'Europe.' },
    scenes: [{ title: 'One', steps: [] }],
  });
const paint = (photo?: string): RegionPaint => ({ color: '#2563eb', isNoData: false, ...(photo ? { photo } : {}) });

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
beforeEach(() => {
  asked.length = 0;
  fakeImages();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the photos of a story', () => {
  it('are found once each', () => {
    expect(projectPhotos(story({ code: 'CH', photo: 'a.jpg' }, 'DE', { code: 'FR', photo: 'b.webp' }, { code: 'ES', photo: 'a.jpg' }))).toEqual(['a.jpg', 'b.webp']);
    expect(projectPhotos(story('CH'))).toEqual([]);
  });

  it('are loading until they are there, and ready then', async () => {
    const done = vi.fn();
    expect(arePhotosLoading(['one.jpg'])).toBe(true);
    requestPhotos(['one.jpg'], done);
    expect(arePhotosLoading(['one.jpg'])).toBe(true);
    expect(readyPhoto(paint('one.jpg'))).toBeUndefined();
    await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(arePhotosLoading(['one.jpg'])).toBe(false);
    expect(readyPhoto(paint('one.jpg'))).toBe('one.jpg');
    expect(readyPhoto(paint())).toBeUndefined();
    expect(asked).toEqual([photoAddress('one.jpg')]);
  });

  it('keep nobody waiting when a file is missing, and leave its country its colour', async () => {
    const done = vi.fn();
    requestPhotos(['missing.jpg', 'two.jpg'], done);
    await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(2));
    expect(arePhotosLoading(['missing.jpg', 'two.jpg'])).toBe(false);
    expect(readyPhoto(paint('missing.jpg'))).toBeUndefined();
    expect(readyPhoto(paint('two.jpg'))).toBe('two.jpg');
  });
});

describe('a photo that does not answer', () => {
  it('counts as missing after 8 seconds, and shows when it comes after all', async () => {
    vi.useFakeTimers();
    const done = vi.fn();
    requestPhotos(['slow.jpg'], done);
    await vi.advanceTimersByTimeAsync(7999);
    expect([arePhotosLoading(['slow.jpg']), done.mock.calls.length]).toEqual([true, 0]);
    await vi.advanceTimersByTimeAsync(1);
    expect([arePhotosLoading(['slow.jpg']), done.mock.calls.length, readyPhoto(paint('slow.jpg'))]).toEqual([false, 1, undefined]);
    late.dispatchEvent(new Event('arrive'));
    await vi.advanceTimersByTimeAsync(0);
    expect([done.mock.calls.length, readyPhoto(paint('slow.jpg'))]).toEqual([2, 'slow.jpg']);
  });

  it('stays ready when it came in time', async () => {
    vi.useFakeTimers();
    const done = vi.fn();
    requestPhotos(['five.jpg'], done);
    await vi.advanceTimersByTimeAsync(20_000);
    expect([done.mock.calls.length, readyPhoto(paint('five.jpg'))]).toEqual([1, 'five.jpg']);
  });
});

describe('a stage with photos', () => {
  const isWaiting = (container: HTMLElement): boolean => container.querySelector('[role=status]') !== null;
  const stages = (project: Project) => render(createElement('div', null, createElement(Stage, { project, timeSeconds: 0 }), createElement(Stage, { project, timeSeconds: 1 })));

  it('waits for them, and asks once, however many stages there are', async () => {
    const project = story({ code: 'CH', photo: 'three.jpg' }, { code: 'FR', photo: 'missing-three.jpg' });
    const { container } = stages(project);
    expect(isWaiting(container)).toBe(true);
    await act(async () => {});
    expect(isWaiting(container)).toBe(false);
    expect(container.querySelectorAll('[data-element-id="europe-ch"]')).toHaveLength(2);
    expect([...asked].sort()).toEqual([photoAddress('missing-three.jpg'), photoAddress('three.jpg')]);
    cleanup();
    expect(isWaiting(stages(project).container)).toBe(false);
    expect(asked).toHaveLength(2);
  });

  it('asks for nothing without one, and is drawn at once', () => {
    expect(isWaiting(stages(story('CH')).container)).toBe(false);
    expect(asked).toEqual([]);
  });
});
