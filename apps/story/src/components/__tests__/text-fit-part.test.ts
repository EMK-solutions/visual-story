import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TextDrift } from '@/lib/measure/drift';
import { TextFitPart, type TextFitView } from '../TextFitPart';

function drift(elementId: string, fit: TextDrift['fit'], more: Partial<TextDrift> = {}): TextDrift {
  return {
    elementId,
    kind: 'title',
    text: elementId,
    box: { width: 400, height: 60 },
    room: { width: 400, height: 60 },
    lines: 1,
    wordsWidth: 360,
    wordsHeight: 40,
    overflowX: 0,
    overflowY: 0,
    slack: 0,
    fit,
    ...more,
  };
}

const VIEW: TextFitView = { current: null, other: null, isChecking: false, error: null, check: () => undefined, layout: 'stored', hasMeasured: false, canCheck: true };
const html = (more: Partial<TextFitView> = {}) => renderToStaticMarkup(createElement(TextFitPart, { ...VIEW, ...more }));
const summaries = (markup: string) => [...markup.matchAll(/data-testid="text-fit-summary">([^<]*)</g)].map((match) => match[1]);
const checkButton = (markup: string) => /<button[^>]*>[^<]*<\/button>/.exec(markup)?.[0] ?? '';
const rows = (markup: string) => [...markup.matchAll(/<tbody>.*<\/tbody>/g)].flatMap((match) => match[0].split('<tr').slice(1));

const OVER = drift('over', 'overflow', { overflowX: 12 });
const FITS = drift('fits', 'fits', { slack: 40 });

describe('TextFitPart', () => {
  it('has not checked yet, with the button enabled', () => {
    const markup = html();
    expect(summaries(markup)).toEqual(['Stored: not checked yet']);
    expect(checkButton(markup)).toContain('Check text fit');
    expect(checkButton(markup)).not.toMatch(/ disabled=""/);
  });

  it('cannot check while playing or while checking', () => {
    expect(checkButton(html({ canCheck: false }))).toMatch(/ disabled=""/);
    const checking = checkButton(html({ isChecking: true }));
    expect(checking).toContain('Checking…');
    expect(checking).toMatch(/ disabled=""/);
  });

  it('sums the texts and lists the overflowing first', () => {
    const markup = html({ current: [FITS, OVER] });
    expect(summaries(markup)).toEqual(['Stored: 2 texts, 1 overflow (max 12.0 px), mean slack 40.0 px']);
    const [first, second] = rows(markup);
    expect(rows(markup)).toHaveLength(2);
    expect(first).toContain('text-red-700');
    expect(first).toContain('+12.0 → / +0.0 ↓');
    expect(second).not.toContain('text-red-700');
    expect(second).toContain('40.0');
  });

  it('lists both layouts, the shown one first, when a measured layout exists', () => {
    const markup = html({ layout: 'measured', hasMeasured: true, current: [FITS], other: [OVER] });
    const [shown, other] = summaries(markup);
    expect(shown).toMatch(/^Measured here: 1 texts/);
    expect(other).toMatch(/^Stored: 1 texts, 1 overflow/);
    expect(summaries(html({ current: [FITS] }))).toHaveLength(1);
  });

  it('shows an error as an alert', () => {
    expect(html({ error: 'no layout' })).toContain('role="alert"');
  });

  it('cuts a long text after 40 characters', () => {
    const text = 'x'.repeat(60);
    expect(html({ current: [drift('long', 'fits', { text })] })).toContain(`${'x'.repeat(40)}…<`);
  });
});
