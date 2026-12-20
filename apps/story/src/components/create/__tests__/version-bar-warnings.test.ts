// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { VersionBar } from '../VersionBar';
import { storedDoc } from './fake-api';

afterEach(cleanup);

const base = storedDoc().versions[0] as StoryboardVersion;
const run = { at: '2026-12-01T11:00:00.000Z', attempts: 1, faults: 0, costUsd: null, seconds: 1 };
const bar = (warnings?: string[]) => {
  const version: StoryboardVersion = { ...base, input: { ...base.input, run: { ...run, ...(warnings ? { warnings } : {}) } } };
  return createElement(VersionBar, { versions: [version], currentVersionId: version.id, version, onView: () => undefined });
};

describe('VersionBar contrast warnings', () => {
  it('shows a disclosure with the warnings of the version', () => {
    render(bar(['warehouse: the words "91%" in tone:negative show at contrast 2.97 on the stage', 'plan: another']));
    expect(screen.getByText('2 contrast warnings')).toBeDefined();
    expect(screen.getByText(/warehouse: the words "91%"/)).toBeDefined();
  });

  it('shows nothing without warnings', () => {
    render(bar());
    expect(screen.queryByText(/contrast warning/)).toBeNull();
  });
});
