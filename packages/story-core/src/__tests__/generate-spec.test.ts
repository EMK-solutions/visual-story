import { describe, expect, it } from 'vitest';
import type { DraftSnapshot } from '../spec-draft';
import type { ChatMessage } from '../verbs/generate';
import { checkSpecDraft, generateStoryboardSpec } from '../verbs/generate-spec';

const item = (label: string, icon: string | null = null) => ({ label, icon, tone: null });
const none = { title: [], titleLayout: null, main: null, mainLook: null, items: [], columns: null, rows: null, gridColumns: null, widths: null, heights: null, at: null, others: null, look: null, size: null, reveal: null, lines: null };

function draft(capabilityLines: string[], capabilities: Record<string, unknown> = {}) {
  return {
    title: 'AI Media Library',
    style: 'informal',
    lengthSeconds: 30,
    scenes: [
      {
        title: 'Overview',
        snapshots: [
          { ...none, name: 'opening', layout: 'center', items: [item('AI Media Library', 'layers')], say: ['Meet the library.'] },
          {
            ...none,
            name: 'capabilities',
            layout: 'columns',
            title: [item('AI Media Library')],
            columns: [[item('Faces', 'scan-face')], [item('Search', 'search')]],
            say: capabilityLines,
            ...capabilities,
          },
        ],
      },
    ],
  };
}

const check = (reply: unknown) => checkSpecDraft(JSON.stringify(reply));

describe('checkSpecDraft', () => {
  it('accepts a draft that compiles and shows it as spec text', () => {
    const result = check(draft(['It spots faces.', 'It finds anything.']));
    expect(result.issues).toEqual([]);
    expect(result.text).toContain('- columns: Faces (scan-face) | Search (search)');
    expect(result.spec?.scenes[0]?.snapshots).toHaveLength(2);
  });

  it('takes commas and brackets in titles and labels', () => {
    const reply = { ...draft(['One.', 'Two.'], { columns: [[item('1,500 seats (EU)', 'armchair')], [item('A | B', 'split')]] }), title: 'Library, v2 (beta)' };
    const result = check(reply);
    expect(result.issues).toEqual([]);
    expect(result.spec?.title).toBe('Library, v2 (beta)');
    expect(result.spec?.scenes[0]?.snapshots[1]?.columns?.flat().map((each) => each.label)).toEqual(['1,500 seats (EU)', 'A | B']);
  });

  it('refuses a double quote in a label', () => {
    const issues = check(draft(['One.', 'Two.'], { columns: [[item('The "big" one', 'star')], [item('Search', 'search')]] })).issues;
    expect(issues).toEqual(['1.2: The "big" one has a double quote; leave it out']);
  });

  it('refuses a label or say line with a line break', () => {
    const issues = check(draft(['One.\nAnd more.', 'Two.'], { columns: [[item('24%\nRevenue', 'trending-up')], [item('Search', 'search')]] })).issues;
    expect(issues).toEqual([
      '1.2: "24% Revenue" has a line break; write it as one line, with a second line of text as its caption',
      '1.2: say line 1 has a line break; write it as one line',
    ]);
  });

  it('drops a field that does nothing from a new draft, and names it in a revision', () => {
    const grid = { layout: 'grid', title: [], columns: null, items: [item('Faces', 'scan-face'), item('Search', 'search')] };
    const idle = draft(['One.', 'Two.'], { ...grid, lines: false, titleLayout: 'grid', mainLook: 'icon' });
    expect(check(idle).issues).toEqual([]);
    expect(check(idle).text).not.toMatch(/lines|title-layout|main-look/);
    expect(checkSpecDraft(JSON.stringify(idle), undefined, 'revision').issues).toContain('1.2 (grid): "mainLook" does nothing in layout grid; leave it out, or use sidebar, ring, tree or sides');
  });

  it('drops "bigger" of the only element from a new draft, and names it in a revision', () => {
    const alone = draft(['One.'], { layout: 'center', title: [], columns: null, items: [item('Faces', 'scan-face')], bigger: 'Faces' });
    expect(check(alone).issues).toEqual([]);
    expect(check(alone).text).not.toContain('bigger');
    expect(checkSpecDraft(JSON.stringify(alone), undefined, 'revision').issues).toEqual([expect.stringContaining('bigger: nothing else is on this picture')]);
  });

  it('keeps a field whose loss would show', () => {
    const row = { layout: 'row', title: [], columns: null, items: [item('Faces'), item('Search')] };
    const issues = (change: Partial<DraftSnapshot>) => check(draft(['One.', 'Two.'], { ...row, ...change })).issues;
    expect(issues({ lines: true })).toEqual(['1.2 (row): lines between the items of layout row can\'t be drawn yet; leave "lines" out and keep the layout']);
    expect(issues({ gridColumns: 2 })).toEqual([]);
    expect(issues({ gridColumns: 3 })).toEqual([expect.stringContaining('does nothing in layout row')]);
    expect(issues({ reveal: 'typing' })).toEqual([expect.stringContaining('typing')]);
  });

  it('keeps the message for a field that asks for a place', () => {
    const row = { layout: 'row', title: [], columns: null, items: [item('Faces'), item('Search')] };
    expect(check(draft(['One.', 'Two.'], { ...row, heights: [50, 50] })).issues).toEqual([]);
    expect(check(draft(['One.', 'Two.'], { ...row, heights: [20, 80] })).issues).toEqual(['1.2 (row): "heights" does nothing in layout row; leave it out, or use column or grid']);
    expect(check(draft(['One.', 'Two.'], { ...row, at: [{ label: 'Faces', cell: 'top-left' }] })).issues).toEqual(['1.2 (row): "at" does nothing in layout row; leave it out, or use grid']);
  });

  it('speaks the label when a key snapshot with one new thing has no say line', () => {
    const say = (capabilities: Record<string, unknown>) => check(draft([], { columns: null, ...capabilities })).spec?.scenes[0]?.snapshots[1]?.say;
    expect(say({ layout: 'row', items: [item('Faces')] })).toEqual(['Faces']);
    expect(say({ layout: 'row', items: [{ ...item('Faces'), subItems: [item('Find'), item('Tag')] }] })).toEqual(['Faces']);
    expect(say({ layout: 'row', title: [item('Why')], items: [item('AI Media Library', 'layers')] })).toEqual(['Why']);
    expect(say({ layout: 'center', title: [], items: [item('AI Media Library', 'layers')], size: 'small' })).toEqual([]);
  });

  it('leaves a picture of what is on screen silent: the whole row between two highlights', () => {
    const row = { layout: 'row', title: [], columns: null, items: [item('Faces'), item('Search')] };
    const highlight = (label: string) => ({ ...none, name: label, layout: 'row', items: [item(label)], others: 'dim', say: [`${label} first.`] });
    const first = draft(['One.', 'Two.'], row);
    const between = { ...none, ...row, name: 'all', reveal: 'together', say: [] };
    const result = check({ ...first, scenes: [{ title: 'All', snapshots: [...first.scenes[0]!.snapshots, highlight('Faces'), between, highlight('Search'), between] }] });
    expect(result.issues).toEqual([]);
    expect(result.spec?.scenes[0]?.snapshots.map(({ say }) => say.length)).toEqual([1, 2, 1, 0, 1, 0]);
    // A highlight is there to be looked at, so it gets a line.
    const wordless = check({ ...first, scenes: [{ title: 'All', snapshots: [...first.scenes[0]!.snapshots, { ...highlight('Faces'), say: [] }] }] });
    expect(wordless.spec?.scenes[0]?.snapshots.at(-1)?.say).toEqual(['Faces']);
  });

  describe('an icon or a tone of one picture only', () => {
    const accent = (label: string) => ({ ...item(label), tone: 'accent' });
    const row = { layout: 'row', title: [], columns: null, items: [item('Faces'), item('Search')] };
    const highlight = { ...none, name: 'faces', layout: 'row', items: [accent('Faces')], others: 'dim', say: ['Faces first.'] };
    const first = draft(['One.', 'Two.'], row);
    const reply = { ...first, scenes: [{ title: 'All', snapshots: [...first.scenes[0]!.snapshots, highlight] }] };
    const tones = (result: ReturnType<typeof check>) => result.spec?.scenes[0]?.snapshots.slice(1).map(({ items }) => items.map(({ tone }) => tone));

    it('goes to every picture of a draft', () => {
      const result = check(reply);
      expect(result.issues).toEqual([]);
      expect(tones(result)).toEqual([['accent', undefined], ['accent']]);
    });

    it('is the first one where two pictures differ', () => {
      const risk = { ...none, ...row, name: 'risk', items: [{ ...item('Faces'), tone: 'warning' }, item('Search')], say: ['Both.'] };
      expect(tones(check({ ...reply, scenes: [{ title: 'All', snapshots: [...reply.scenes[0]!.snapshots, risk] }] }))).toEqual([['accent', undefined], ['accent'], ['accent', undefined]]);
    });

    it('is an issue in a revision', () => {
      expect(checkSpecDraft(JSON.stringify(reply), undefined, 'revision').issues.join()).toContain('had no tone accent');
    });

    it('leaves a text alone that gets its icon later', () => {
      const text = { ...none, name: 'name', layout: 'center', items: [item('Faces')], say: ['Faces.'] };
      const result = check({ ...first, scenes: [{ title: 'All', snapshots: [text, { ...none, name: 'card', layout: 'row', items: [item('Faces', 'scan-face'), item('Search', 'search')], look: 'icon-label', say: ['Search.'] }] }] });
      expect(result.issues).toEqual([]);
      expect(result.spec?.scenes[0]?.snapshots[0]?.items[0]?.icon).toBeUndefined();
    });
  });

  it('reads bigger on the only element of a revision as the next size, up to the largest', () => {
    const alone = (size: string | null, more: object = {}) =>
      checkSpecDraft(JSON.stringify({ ...draft([]), scenes: [{ title: 'One', snapshots: [{ ...none, name: 'one', layout: 'row', items: [item('14 minutes')], size, bigger: '14 minutes', say: ['Fourteen.'], ...more }] }] }), undefined, 'revision');
    for (const [size, next] of [['small', 'normal'], ['normal', 'large'], ['large', 'hero']]) {
      const shot = alone(size!).spec?.scenes[0]?.snapshots[0];
      expect(shot).toMatchObject({ size: next });
      expect(shot).not.toHaveProperty('bigger');
    }
    expect(alone(null).spec?.scenes[0]?.snapshots[0]?.size).toBe('large');
    expect(alone('hero').issues).toEqual(['1.1 (row): bigger: nothing else is on this picture, and "14 minutes" has the largest size already; leave "bigger" out']);
    expect(alone(null, { items: [item('14 minutes'), item('22 before')], say: ['One.', 'Two.'] }).spec?.scenes[0]?.snapshots[0]?.bigger).toBe('14 minutes');
  });

  it('keeps a goal in its corner when the next part lists it there again', () => {
    const goal = { ...none, name: 'goal', layout: 'grid', items: [item('Plant 10,000 trees')], at: [{ label: 'Plant 10,000 trees', cell: 'top-left' }], look: 'text', size: 'small', say: ['Our goal.'] };
    const sources = { ...none, name: 'sources', via: 'move-on', zoomInto: null, layout: 'grid', gridColumns: 2, at: goal.at, items: [item('Plant 10,000 trees'), item('Schools'), item('Companies'), item('Donors')], say: ['Schools.', 'Companies.', 'Donors.'] };
    const last = (...snapshots: unknown[]) => {
      const result = check({ ...draft([]), scenes: [{ title: 'Goal', snapshots }] });
      expect(result.issues).toEqual([]);
      return result.spec?.scenes[0]?.snapshots.at(-1);
    };
    const kept = last(goal, sources);
    expect(kept?.items.map(({ label }) => label)).toEqual(['Schools', 'Companies', 'Donors']);
    expect(kept).not.toHaveProperty('at');
    // A tile of the next picture: it was no small thing in a corner, it goes elsewhere, or nothing is to stay.
    expect(last({ ...goal, size: 'normal' }, sources)?.items).toHaveLength(4);
    expect(last(goal, { ...sources, at: [{ label: 'Plant 10,000 trees', cell: 'bottom-right' }] })?.items).toHaveLength(4);
    expect(last(goal, { ...sources, others: 'leave' })?.items).toHaveLength(4);
  });

  it('takes a back without a say line as a silent one', () => {
    const row = { layout: 'row', title: [], columns: null, items: [item('Faces'), item('Search')] };
    const zoom = { ...none, name: 'faces', via: 'zoom-into', zoomInto: 'Faces', layout: 'center', say: ['Faces.'] };
    const back = { ...none, name: 'again', via: 'back', zoomInto: null, layout: 'row', say: [] };
    const first = draft(['One.', 'Two.'], row);
    const replyWith = (last: object) => ({ ...first, scenes: [{ title: 'All', snapshots: [...first.scenes[0]!.snapshots, zoom, last] }] });
    for (const last of [back, { ...back, items: row.items }]) {
      const result = check(replyWith(last));
      expect(result.issues).toEqual([]);
      expect(result.spec?.scenes[0]?.snapshots.at(-1)?.say).toEqual([]);
    }
  });

  it('asks in plain words for the say lines of several new things', () => {
    expect(check(draft([])).issues).toEqual(['1.2 (columns): 0 say lines for 2 new items; write a short spoken sentence about each, in this order: "Faces", "Search"']);
  });

  it('names the new things when they come together without a say line', () => {
    expect(check(draft([], { reveal: 'together' })).spec?.scenes[0]?.snapshots[1]?.say).toEqual(['Faces and Search.']);
    const row = { layout: 'row', columns: null, reveal: 'together', items: [item('Assembly'), item('Painting'), item('Packaging')] };
    expect(check(draft([], row)).spec?.scenes[0]?.snapshots[1]?.say).toEqual(['Assembly, Painting and Packaging.']);
  });

  it('takes a title alone, whatever its layout', () => {
    const result = check(draft(['Just the name.'], { layout: 'row', columns: null }));
    expect(result.issues).toEqual([]);
    expect(result.text).toMatch(/capabilities\n- title: AI Media Library\n- say/);
  });

  it('names the key snapshot of a wrong shape', () => {
    expect(check(draft(['One.', 'Two.'], { layout: 'spiral' })).issues.join()).toMatch(/^1\.2 layout: /);
  });
});

describe('generateStoryboardSpec', () => {
  it('retries with the compile issues and accepts the corrected draft', async () => {
    const replies = [JSON.stringify(draft(['Only one line.'])), JSON.stringify(draft(['It spots faces.', 'It finds anything.']))];
    const seen: ChatMessage[][] = [];
    const result = await generateStoryboardSpec({
      brief: 'Introduce the AI Media Library and two of its capabilities.',
      guide: 'guide',
      chat: async (messages) => {
        seen.push(messages);
        return replies.shift() ?? '';
      },
    });
    expect(result.ok).toBe(true);
    expect(result.attempts).toBe(2);
    expect(seen[1]?.at(-1)?.content).toContain('1.2 (columns): 1 say line for 2 new items; write a short spoken sentence about each, in this order: "Faces", "Search"');
  });

  it('keeps the issues of each failed attempt', async () => {
    const replies = ['no JSON', JSON.stringify(draft(['Only one line.'])), JSON.stringify(draft(['It spots faces.', 'It finds anything.']))];
    const answer = (list: string[]) => async () => list.shift() ?? '';
    const result = await generateStoryboardSpec({ brief: 'b', guide: 'g', chat: answer([...replies]) });
    expect(result).toMatchObject({ ok: true, attempts: 3, issues: [] });
    expect(result.attemptIssues).toEqual([[expect.stringContaining('not valid JSON')], [expect.stringContaining('1 say line for 2 new items')]]);
    const failed = await generateStoryboardSpec({ brief: 'b', guide: 'g', chat: answer(replies.slice(0, 2)), maxAttempts: 2 });
    expect(failed.attemptIssues).toHaveLength(2);
    expect(failed.attemptIssues[1]).toEqual(failed.issues);
  });
});
