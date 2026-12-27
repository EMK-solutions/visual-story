// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_FRAME, VERTICAL_FRAME, type Project } from '@visual-flow/story-core';
import { JudgeStill, type StillSource } from '../JudgeStill';

const mocks = vi.hoisted(() => ({ fetchVersion: vi.fn(), readVersion: vi.fn() }));
vi.mock('../gallery-api', () => ({ fetchVersion: mocks.fetchVersion }));
vi.mock('@/components/create/studio-api', () => ({ readVersion: mocks.readVersion }));
vi.mock('../../../Stage', () => ({ Stage: () => createElement('div', { 'data-testid': 'stage' }) }));

const project = { frame: DEMO_FRAME } as Project;
const GALLERY: StillSource = { kind: 'gallery', patternId: 'GAL-TST-01', versionId: 'a' };
const STORYBOARD: StillSource = { kind: 'storyboard', storyboardId: 'parcel-1a2b3c', versionId: 'v1' };

const show = (source: StillSource) => render(createElement(JudgeStill, { source, timeSeconds: 0 }));
const root = (container: HTMLElement) => container.firstElementChild as HTMLElement;

beforeEach(() => {
  mocks.fetchVersion.mockReset().mockResolvedValue({ project });
  mocks.readVersion.mockReset().mockResolvedValue({ version: {}, answer: null, project, textSteps: [] });
});
afterEach(cleanup);

describe('JudgeStill', () => {
  it('draws a gallery version', async () => {
    show(GALLERY);
    expect(await screen.findByTestId('stage')).toBeTruthy();
    expect(mocks.fetchVersion).toHaveBeenCalledWith('GAL-TST-01', 'a');
    expect(mocks.readVersion).not.toHaveBeenCalled();
  });

  it('draws a storyboard version', async () => {
    show(STORYBOARD);
    expect(await screen.findByTestId('stage')).toBeTruthy();
    expect(mocks.readVersion).toHaveBeenCalledWith('parcel-1a2b3c', 'v1');
    expect(mocks.fetchVersion).not.toHaveBeenCalled();
  });

  it.each([
    ['16:9', DEMO_FRAME, '1920px', '1080px'],
    ['9:16', VERTICAL_FRAME, '1080px', '1920px'],
  ])('has the size of a story in %s', async (_, frame, width, height) => {
    mocks.fetchVersion.mockResolvedValue({ project: { frame } });
    const { container } = show(GALLERY);
    expect([root(container).style.width, root(container).style.height]).toEqual(['1920px', '1080px']);
    await screen.findByTestId('stage');
    expect([root(container).style.width, root(container).style.height]).toEqual([width, height]);
  });

  it('says so when the storyboard version has no project', async () => {
    mocks.readVersion.mockResolvedValue({ version: {}, answer: null, project: null, textSteps: [] });
    const { container } = show(STORYBOARD);
    await waitFor(() => expect(root(container).getAttribute('data-problem')).toBe('This version has no project.'));
    expect(screen.queryByTestId('stage')).toBeNull();
  });

  it('shows the message of a failed read', async () => {
    mocks.readVersion.mockRejectedValue(new Error('No such version.'));
    const { container } = show(STORYBOARD);
    await waitFor(() => expect(root(container).getAttribute('data-problem')).toBe('No such version.'));
  });

  it('does not fetch again for an equal new source', async () => {
    const { rerender } = show(STORYBOARD);
    await screen.findByTestId('stage');
    rerender(createElement(JudgeStill, { source: { ...STORYBOARD }, timeSeconds: 0 }));
    await screen.findByTestId('stage');
    expect(mocks.readVersion).toHaveBeenCalledTimes(1);
  });
});
