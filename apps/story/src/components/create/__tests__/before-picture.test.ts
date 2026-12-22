// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BeforePicture, type BeforePictureProps } from '../BeforePicture';

vi.mock('../../Stage', () => ({ Stage: ({ timeSeconds }: { timeSeconds: number }) => createElement('output', null, String(timeSeconds)) }));

afterEach(cleanup);

/** Only what the picture reads. */
const base = {
  status: 'ready',
  versionId: 'v1',
  board: { project: {} },
  comparison: { rows: [{ frameId: 'p3', label: '2.1', title: 'To the door', change: 'changed', left: { seconds: 7.5 } }] },
} as unknown as BeforePictureProps['base'];

describe('BeforePicture', () => {
  it('draws the version before at the moment of the same frame', () => {
    render(createElement(BeforePicture, { base, frameId: 'p3', shownId: 'v2' }));
    expect(screen.getByRole('img', { name: 'Before, v1: Frame 2.1 To the door' }).textContent).toBe('7.5');
  });
});
