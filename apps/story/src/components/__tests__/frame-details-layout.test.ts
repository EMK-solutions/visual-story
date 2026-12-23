// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, expect, it } from 'vitest';
import { keySnapshotIds } from '@/lib/frame-origins';
import { frameAreaStory } from '../frame-area-demos';
import { FrameDetails } from '../FrameDetails';
import { speakerStory } from '../speaker-demos';

afterEach(cleanup);

/** The line about the layout of each key frame. */
const lines = (project: Project) =>
  keySnapshotIds(project).map((snapshotId) => {
    render(createElement(FrameDetails, { project, snapshotId, origin: undefined }));
    const words = screen.queryByTestId('speaker-layout')?.textContent ?? null;
    cleanup();
    return words;
  });

it('names the layout of each frame of a story with a speaker', () => {
  expect(lines(speakerStory('speaker-split-corner'))).toEqual([
    'Layout: Speaker left, animation 60%',
    'Layout: Speaker left, animation 60%',
    'Layout: Speaker in the bottom left corner',
    'Layout: Speaker left, animation 60%',
  ]);
});

it('says nothing for a story without one', () => {
  expect(new Set(lines(frameAreaStory('fa-agenda')))).toEqual(new Set([null]));
});
