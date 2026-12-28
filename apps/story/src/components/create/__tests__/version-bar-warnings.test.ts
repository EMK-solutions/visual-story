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
const bar = (warnings?: string[], answers?: { faults: string[] }[]) => {
  const version: StoryboardVersion = { ...base, input: { ...base.input, run: { ...run, ...(warnings ? { warnings } : {}), ...(answers ? { answers } : {}) } } };
  return createElement(VersionBar, { versions: [version], currentVersionId: version.id, version, onView: () => undefined });
};

describe('VersionBar contrast warnings', () => {
  it('shows a disclosure with the warnings of the version', () => {
    render(bar(['warehouse: the words "91%" in tone:negative show at contrast 2.97 on the stage', 'plan: another']));
    expect(screen.getByText('2 things to check')).toBeDefined();
    expect(screen.getByText(/warehouse: the words "91%"/)).toBeDefined();
  });

  it('shows nothing without warnings', () => {
    render(bar());
    expect(screen.queryByText(/to check|corrections/)).toBeNull();
  });
});

describe('VersionBar corrections', () => {
  it('shows what the checks found in each answer', () => {
    render(bar(undefined, [{ faults: ['Picture "One": "a" and "b" overlap by 20%.'] }, { faults: [] }]));
    expect(screen.getByText('What the corrections were for (2 answers)')).toBeDefined();
    expect(screen.getByText('Answer 1: 1 fault')).toBeDefined();
    expect(screen.getByText(/overlap by 20%/)).toBeDefined();
    expect(screen.getByText('Answer 2: no faults')).toBeDefined();
  });
});
