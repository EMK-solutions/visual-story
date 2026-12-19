import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { estimateMeasurer } from '@visual-flow/story-core';
import type { Project } from '@visual-flow/story-core';
import type { MeasuredLayout } from '@/lib/measure/measured-layout';
import { LayoutSwitch } from '../LayoutSwitch';
import type { LayoutChoice } from '../use-layout-choice';

const PROJECT = {} as Project;
const BOXES = { texts: 19, changed: 4, ids: [] };

const html = (measured: MeasuredLayout, choice: LayoutChoice = 'measured') =>
  renderToStaticMarkup(createElement(LayoutSwitch, { choice, measured, onChange: () => undefined }));

const status = (markup: string) => /data-testid="layout-status"[^>]*>([^<]*)</.exec(markup)?.[1];
const pressed = (markup: string) => [...markup.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([^<]*)</g)].map((match) => match[1]);
const measuredButton = (markup: string) => /<button[^>]*>Measured here</.exec(markup)?.[0] ?? '';
const ready = (faults: string[]): MeasuredLayout => ({ status: 'ready', font: 'inter', measurer: estimateMeasurer, project: PROJECT, faults, boxes: BOXES, ms: 3.14 });

describe('LayoutSwitch', () => {
  it('waits for the fonts with Measured here pressed and the stored layout shown', () => {
    const markup = html({ status: 'waiting', font: 'inter' });
    expect(status(markup)).toBe('Measuring in Inter…');
    expect(pressed(markup)).toEqual(['Measured here']);
    expect(markup).toContain('data-shown="stored"');
  });

  it('shows the measured layout with its numbers once ready', () => {
    const markup = html(ready([]));
    expect(status(markup)).toBe('Measured here in Inter: 4 of 19 text boxes differ, 3.1 ms');
    expect(markup).toContain('data-shown="measured"');
    expect(markup).not.toContain('layout-faults');
    expect(measuredButton(markup)).not.toContain('disabled');
    expect(measuredButton(markup)).not.toContain('title=');
  });

  it('counts and lists the checks of the layout made here', () => {
    const markup = html(ready(['first fault', 'second fault']));
    expect(status(markup)).toMatch(/, 2 checks$/);
    expect(markup).toContain('data-testid="layout-faults"');
    expect(markup).toContain('<li>first fault</li>');
    expect(markup).toContain('<li>second fault</li>');
    expect(status(html(ready(['only one'])))).toMatch(/, 1 check$/);
  });

  it('draws the stored layout when it is chosen', () => {
    const markup = html(ready([]), 'stored');
    expect(pressed(markup)).toEqual(['Stored']);
    expect(markup).toContain('data-shown="stored"');
  });

  it('keeps the stored layout when the answer does not assemble here', () => {
    const markup = html({ status: 'failed', font: 'inter', faults: ['broken'], ms: 1 });
    expect(status(markup)).toBe('Not laid out here (1 fault); stored shown');
    expect(measuredButton(markup)).toContain('disabled');
    expect(measuredButton(markup)).toContain('cursor-not-allowed');
    expect(measuredButton(markup)).toContain('opacity-40');
    expect(measuredButton(markup)).toContain('title="The answer could not be laid out here; see the checks beside the switch"');
    expect(pressed(markup)).toEqual(['Stored']);
    expect(markup).toContain('data-shown="stored"');
  });
});

describe('LayoutSwitch: local edits and refreshing (TM P7.3)', () => {
  const withProps = (measured: MeasuredLayout, extra: { edits?: number; isRefreshing?: boolean }) =>
    renderToStaticMarkup(createElement(LayoutSwitch, { choice: 'measured', measured, onChange: () => undefined, ...extra }));
  const badge = (markup: string) => /data-testid="layout-edits"[^>]*>([^<]*)</.exec(markup)?.[1]?.replace('&#x27;', "'");

  it('says how many local text edits there are', () => {
    expect(badge(withProps(ready([]), { edits: 2 }))).toBe("2 local text edits: only in Measured here; the story's files are unchanged");
    expect(badge(withProps(ready([]), { edits: 1 }))).toBe("1 local text edit: only in Measured here; the story's files are unchanged");
  });

  it('has no badge without edits', () => {
    expect(withProps(ready([]), { edits: 0 })).not.toContain('layout-edits');
    expect(html(ready([]))).not.toContain('layout-edits');
  });

  it('adds a suffix to a ready layout that is refreshing, and only then', () => {
    expect(status(withProps(ready([]), { isRefreshing: true }))).toMatch(/ · measuring new letters…$/);
    expect(status(withProps(ready([]), { isRefreshing: false }))).not.toContain('measuring new letters');
    expect(status(withProps({ status: 'waiting', font: 'inter' }, { isRefreshing: true }))).toBe('Measuring in Inter…');
  });
});
