import type { TextStep } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { textEditsSchema } from '@/lib/storyboard-doc';
import { textStepSchema, textStepsOf, withTextEditsOf, withTextStepsOf } from '@/lib/version-text-edits';

const step = (id: string): TextStep => ({ id, at: '2026-12-27T10:00:00.000Z', elementId: 'title', frameId: 'p1', change: { kind: 'italic', to: true } });

describe('the text edits of versions', () => {
  it('reads and replaces the steps of one version, and drops an empty list', () => {
    const edits = withTextStepsOf(withTextStepsOf(undefined, 'v1', [step('a')]), 'v2', [step('b')]);
    expect(textStepsOf(edits, 'v2')).toEqual([step('b')]);
    expect(textStepsOf(edits, 'v3')).toBe(textStepsOf(undefined, 'v1'));
    expect(withTextStepsOf(edits, 'v1', [])).toEqual([{ versionId: 'v2', steps: [step('b')] }]);
  });

  it('adds the steps of the server only for a version the page has none for', () => {
    const local = [{ versionId: 'v1', steps: [step('a')] }];
    const server = [{ versionId: 'v1', steps: [step('old')] }, { versionId: 'v2', steps: [step('b')] }];
    expect(withTextEditsOf(local, server, 'v1')).toBe(local);
    expect(withTextEditsOf(local, server, 'v2')).toEqual([local[0], server[1]]);
  });

  it.each<[string, unknown]>([
    ['an unknown kind', { kind: 'underline', to: true }],
    ['a colour that is no role', { kind: 'tone', to: '#ff0000' }],
    ['a box without a size', { kind: 'box', from: { x: 0, y: 0, width: 1, height: 1 }, to: { x: 0, y: 0, width: 0, height: 1 } }],
    ['words that are too long', { kind: 'words', field: 'text', from: 'a', to: 'x'.repeat(1001) }],
    ['a field it does not know', { kind: 'italic', to: true, extra: 1 }],
  ])('refuses %s', (_name, change) => {
    expect(textStepSchema.safeParse({ ...step('a'), change }).success).toBe(false);
  });

  it('refuses two lists for one version', () => {
    const list = { versionId: 'v1', steps: [step('a')] };
    expect(textEditsSchema.safeParse([list]).success).toBe(true);
    expect(textEditsSchema.safeParse([list, list]).success).toBe(false);
  });
});
