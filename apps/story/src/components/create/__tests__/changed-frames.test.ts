// @vitest-environment jsdom
import { assembleKeyFrames, KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE, splitUpdateAnswer, type Project } from '@visual-flow/story-core';
import { cleanup, screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, type FakeRoute } from './fake-api';
import { openVersions } from './review-page';
import { baseRoute, RENAMED, showVersion, UPDATED, type Shown } from './update-page-host';

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const names = () =>
  within(screen.getByRole('navigation', { name: 'Frames' }))
    .getAllByRole('button', { name: /^Frame / })
    .map((button) => button.getAttribute('aria-label') ?? '');
/** 'label change' of every tile marked in the band. */
const marked = () =>
  names().flatMap((name) => {
    const found = /^Frame (\S+) .*, (changed|new)(,|$)/.exec(name);
    return found ? [`${found[1]} ${found[2]}`] : [];
  });

/** The project with everything seen in one frame 10 px further right, as another version of the engine would lay it out. */
function laidOutAnew(project: unknown, frameId: string): unknown {
  const copy = structuredClone(project) as Project;
  const still = copy.story.snapshots.find((snapshot) => snapshot.id === frameId);
  for (const state of Object.values(still?.states ?? {})) state.x += 10;
  return copy;
}

/** The fixture's update with another title on one frame. */
function retitled(frameId: string): Shown {
  const { request, answer } = KEY_FRAMES_UPDATE_FIXTURE;
  const rest = structuredClone(splitUpdateAnswer(answer, request).answer) as { snapshots: { id: string; title: string }[] };
  for (const snapshot of rest.snapshots) if (snapshot.id === frameId) snapshot.title = 'Another title';
  const assembled = assembleKeyFrames(rest, KEY_FRAMES_FIXTURES.parcel.segments, 'parcel');
  return { version: UPDATED.version, answer: JSON.stringify(rest), project: JSON.parse(JSON.stringify(assembled.project)) as unknown };
}

async function showUpdate(user: UserEvent): Promise<void> {
  await openVersions(user);
  await user.click(screen.getByRole('button', { name: 'Show this update' }));
}

/** 'label change' of the rows *Compare* calls changed or new. */
async function comparedChanges(user: UserEvent): Promise<string[]> {
  await user.click(screen.getByRole('button', { name: 'Compare' }));
  const list = await screen.findByRole('list', { name: 'Compared key frames' }, { timeout: 5_000 });
  return within(list)
    .getAllByRole('listitem')
    .flatMap((row) => {
      const change = row.getAttribute('data-change');
      return change === 'changed' || change === 'new' ? [`${row.querySelector('p.font-medium')?.textContent?.split(' ')[0]} ${change}`] : [];
    });
}

async function showMarked(shown: Shown = UPDATED, base: FakeRoute = baseRoute): Promise<UserEvent> {
  const user = await showVersion(shown, base);
  await showUpdate(user);
  return user;
}

describe('the changed frames', () => {
  it.each([
    ['one frame changed', UPDATED, ['2.1 changed'], 'Changed: frame 2.1.'],
    ['a frame more and a frame less', RENAMED, ['2.1 changed', '2.2 new'], 'Gone: 2.2 The next day (in v1).'],
  ] as const)('are marked in the band exactly as Compare calls them, %s (AC-SR-004-3)', async (_name, shown, expected, line) => {
    const user = await showMarked(shown);
    await screen.findByText(line, undefined, { timeout: 5_000 });
    expect(marked()).toEqual(expected);
    // The band goes away with *Compare*.
    expect(await comparedChanges(user)).toEqual([...expected]);
  });

  it('leave a fixed frame that only another engine laid out differently as stayed, and Compare still shows it', async () => {
    const user = await showMarked({ ...UPDATED, project: laidOutAnew(UPDATED.project, 'p1') });
    expect(await screen.findByText('Changed: frame 2.1.', undefined, { timeout: 5_000 })).toBeTruthy();
    expect(screen.getByText('Stayed as they were: frames 1.1 and 1.2.')).toBeTruthy();
    expect(marked()).toEqual(['2.1 changed']);
    expect(await comparedChanges(user)).toEqual(['1.1 changed', '2.1 changed']);
  });

  it('count a fixed frame with another title as changed, not as stayed', async () => {
    await showMarked(retitled('p1'));
    expect(await screen.findByText('Changed: frames 1.1 and 2.1.', undefined, { timeout: 5_000 })).toBeTruthy();
    expect(screen.getByText('Stayed as it was: frame 1.2.')).toBeTruthy();
    expect(marked()).toEqual(['1.1 changed', '2.1 changed']);
  });

  it('are named in the tab: changed, new and gone', async () => {
    await showMarked(RENAMED);
    expect(await screen.findByText('New: frame 2.2.', undefined, { timeout: 5_000 })).toBeTruthy();
    expect(screen.getByText('Changed: frame 2.1.')).toBeTruthy();
  });

  it('are marked under All too, and in a folded scene counted', async () => {
    const user = await showMarked();
    await screen.findByText('Changed: frame 2.1.', undefined, { timeout: 5_000 });
    await user.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getAllByRole('button', { name: /^Frame 2\.1 .*, changed/ })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Fold scene 2' }));
    expect(screen.getByText('2 frames · 1 changed')).toBeTruthy();
  });

  it('are marked only while the Update tab is there', async () => {
    const user = await showVersion();
    await screen.findByRole('button', { name: 'Hold to see before' });
    await vi.waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Hold to see before' }).disabled).toBe(false), { timeout: 5_000 });
    expect(marked()).toEqual([]);
    await showUpdate(user);
    expect(marked()).toEqual(['2.1 changed']);
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(marked()).toEqual([]);
    await showUpdate(user);
    expect(marked()).toEqual(['2.1 changed']);
  });

  it('are not marked when the version before cannot be read; the tab says so and tries again', async () => {
    let isDown = true;
    const user = await showMarked(UPDATED, (init, url) => (isDown ? jsonResponse({ error: 'Not there.' }, 500) : baseRoute(init, url)));
    expect(await screen.findByText('The changed frames cannot be marked: Not there.')).toBeTruthy();
    expect(marked()).toEqual([]);
    isDown = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Changed: frame 2.1.', undefined, { timeout: 5_000 })).toBeTruthy();
    expect(marked()).toEqual(['2.1 changed']);
  });
});
