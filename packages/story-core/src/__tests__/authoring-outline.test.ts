import { describe, expect, it } from 'vitest';
import { outlineBeatCounts, outlineToPrompt, parseItem, parseLength, parseOutline } from '../authoring-outline';
import { Q4_PLATFORM_OUTLINE } from '../fixtures/outlines';

function issuesOf(text: string, isKnownIcon?: (icon: string) => boolean): string[] {
  const result = parseOutline(text, isKnownIcon ? { isKnownIcon } : {});
  return result.ok ? [] : result.issues;
}

describe('parseOutline', () => {
  it('reads the doc example', () => {
    const result = parseOutline(Q4_PLATFORM_OUTLINE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { outline } = result;
    expect(outline).toMatchObject({
      title: 'Q4 platform plan',
      audience: 'leadership',
      lengthSeconds: 90,
      takeaway: 'three pillars, payments first',
    });
    expect(outline.sections.map((section) => section.title)).toEqual(['Three pillars', 'Payments in depth']);
    expect(outline.sections[0]?.main).toEqual({ label: 'Platform', icon: 'lucide:layers' });
    expect(outline.sections[0]?.items.map((item) => item.label)).toEqual(['Payments', 'Search', 'Mobile']);
    expect(outline.sections[1]?.focus).toBe('Payments');
    expect(outline.sections[1]?.items[2]).toEqual({ label: 'Fraud', icon: 'lucide:shield', tone: 'warning' });
    expect(outlineBeatCounts(outline)).toEqual([4, 2]);
  });

  it('ignores doc annotations after an arrow', () => {
    const text = Q4_PLATFORM_OUTLINE.replace('## Three pillars', '## Three pillars        ← section: one message');
    const result = parseOutline(text);
    expect(result.ok && result.outline.sections[0]?.title).toBe('Three pillars');
  });

  it('reports a missing title, missing lines and an unknown field with line numbers', () => {
    const issues = issuesOf('## Alone\n- main: X\n- colour: red\n');
    expect(issues).toContain('line 3: unknown field "colour"');
    expect(issues).toContain('The outline needs a "# title" line');
    expect(issues.some((issue) => issue.includes('add a "- say:" list'))).toBe(true);
  });

  it('rejects a focus that no earlier section introduced', () => {
    const issues = issuesOf('# T\n## A\n- focus: Ghost\n- say:\n  - Hi.\n');
    expect(issues).toEqual(['section 1 "A": focus "Ghost" is not an item of an earlier section']);
  });

  it('caps a section at eight beats', () => {
    const say = Array.from({ length: 9 }, (_, index) => `  - Line ${index}.`).join('\n');
    expect(issuesOf(`# T\n## Long\n- say:\n${say}\n`)[0]).toMatch(/9 beats/);
  });

  it('checks icons when asked', () => {
    const issues = issuesOf(Q4_PLATFORM_OUTLINE, (icon) => icon !== 'lucide:wallet');
    expect(issues).toEqual(['section 1 "Three pillars": icon "wallet" of "Payments" does not exist']);
  });

  it('accepts a hint and rejects an unknown one', () => {
    const ok = parseOutline('# T\n## A\n- items: X\n- hint: zoom\n- say:\n  - One.\n  - Two.\n');
    expect(ok.ok && ok.outline.sections[0]?.hint).toBe('zoom');
    expect(issuesOf('# T\n## A\n- hint: spin\n- say:\n  - One.\n')[0]).toMatch(/hint "spin"/);
  });
});

describe('outline helpers', () => {
  it('parses item forms', () => {
    expect(parseItem('Search')).toEqual({ label: 'Search' });
    expect(parseItem('Ops (lucide:settings, neutral)')).toEqual({ label: 'Ops', icon: 'lucide:settings', tone: 'neutral' });
  });

  it('parses lengths', () => {
    expect(parseLength('90 s')).toBe(90);
    expect(parseLength('2 min')).toBe(120);
    expect(parseLength('1:30')).toBe(90);
    expect(parseLength('soon')).toBeNull();
  });

  it('writes a numbered prompt with the beat count per section', () => {
    const result = parseOutline(Q4_PLATFORM_OUTLINE);
    if (!result.ok) throw new Error('example must parse');
    const prompt = outlineToPrompt(result.outline);
    expect(prompt).toContain('## Section 2: Payments in depth (2 beats)');
    expect(prompt).toContain('- items: Checkout (lucide:shopping-cart); Refunds (lucide:refresh-cw); Fraud (lucide:shield, tone warning)');
    expect(prompt).toContain('  1. Payments come first this quarter.');
  });
});
