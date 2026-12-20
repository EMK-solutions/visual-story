import { describe, expect, it } from 'vitest';
import { expandTemplates, templateCopyId } from '../free/templates';

const templates = {
  task: {
    tone: '{{tone}}',
    content: {
      kind: 'panel',
      width: 480,
      height: 140,
      children: [
        { id: 'icon', content: { kind: 'icon', icon: '{{icon}}' }, box: { x: 20, y: 30, width: 80, height: 80 } },
        { id: 'name', content: { kind: 'text', text: 'Task: {{title}}', style: 'title' }, box: { x: 120, y: 30, width: 340, height: 80 } },
      ],
      arrange: [{ ids: ['icon', 'name'], layout: 'row', area: { x: 0, y: 0, width: 480, height: 140 } }],
    },
  },
  score: { content: { kind: 'figure', value: '{{value}}', label: 'points' } },
};

describe('expandTemplates', () => {
  it('fills the slots, prefixes the ids inside the template and the references to them, and lets the element win', () => {
    const { elements, faults } = expandTemplates([{ id: 'login', use: 'task', with: { title: 'Login', icon: 'lucide:log-in', tone: 'positive' }, look: { corners: 8 } }], templates);
    expect(faults).toEqual([]);
    expect(elements[0]).toMatchObject({ id: 'login', tone: 'positive', look: { corners: 8 } });
    const content = elements[0]?.content as { children: Array<{ id: string; content: Record<string, unknown> }>; arrange: Array<{ ids: string[] }> };
    expect(content.children.map((child) => child.id)).toEqual(['login--icon', 'login--name']);
    expect(content.children[1]?.content.text).toBe('Task: Login');
    expect(content.arrange[0]?.ids).toEqual(['login--icon', 'login--name']);
  });

  it('keeps a whole-slot value as it is, and uses templates inside panels', () => {
    const { elements } = expandTemplates([{ id: 'board', content: { kind: 'panel', children: [{ id: 'q1', use: 'score', with: { value: 42 }, box: { x: 0, y: 0, width: 10, height: 10 } }] } }], templates);
    const child = (elements[0]?.content as { children: Array<{ id: string; content: Record<string, unknown>; box: unknown }> }).children[0];
    expect(child).toMatchObject({ id: 'q1', content: { kind: 'figure', value: 42 }, box: { x: 0 } });
  });

  it('names an unknown template and slots left empty', () => {
    expect(expandTemplates([{ id: 'x', use: 'card' }], templates).faults).toEqual(['Element "x" uses the template "card", which does not exist; the templates are task, score.']);
    expect(expandTemplates([{ id: 'x', use: 'task', with: { title: 'X' } }], templates).faults).toEqual(['Element "x" leaves slots of the template "task" empty: tone, icon. Give them in "with".']);
  });
});

type Rec = Record<string, unknown>;

/** Every element record of a list, deep through `content.children`, by id. */
function byId(elements: readonly Rec[]): Map<string, Rec> {
  const out = new Map<string, Rec>();
  const walk = (element: Rec): void => {
    out.set(String(element.id), element);
    const content = element.content as { children?: unknown } | undefined;
    if (Array.isArray(content?.children)) (content.children as Rec[]).forEach(walk);
  };
  elements.forEach(walk);
  return out;
}

const loginWith = { title: 'Login', icon: 'lucide:log-in', tone: 'positive' };

describe('the link to the template (TT P3.2)', () => {
  it('links the copy to its template and each element inside it to its part', () => {
    const all = byId(expandTemplates([{ id: 'login', use: 'task', with: loginWith }], templates).elements);
    expect(all.get('login')?.template).toEqual({ id: 'task' });
    expect(all.get('login--icon')?.template).toEqual({ id: 'task', part: 'icon' });
    expect(all.get('login--name')?.template).toEqual({ id: 'task', part: 'name' });
  });

  it('links elements at any depth of the children', () => {
    const card = { content: { kind: 'panel', children: [{ id: 'head', content: { kind: 'panel', children: [{ id: 'title', content: { kind: 'text', text: '{{title}}' } }] } }] } };
    const all = byId(expandTemplates([{ id: 'login', use: 'card', with: { title: 'Login' } }], { card }).elements);
    expect(all.get('login--head')?.template).toEqual({ id: 'card', part: 'head' });
    expect(all.get('login--title')?.template).toEqual({ id: 'card', part: 'title' });
  });

  it('lets the innermost template win for a child that uses another template', () => {
    const chip = { content: { kind: 'panel', children: [{ id: 'text', content: { kind: 'text', text: '{{words}}' } }] } };
    const task = { content: { kind: 'panel', children: [{ id: 'badge', use: 'chip', with: { words: '{{title}}' } }] } };
    const all = byId(expandTemplates([{ id: 'login', use: 'task', with: { title: 'Login' } }], { task, chip }).elements);
    expect(all.get('login')?.template).toEqual({ id: 'task' });
    expect(all.get('login--badge')?.template).toEqual({ id: 'chip' });
    expect(all.get('login--badge--text')?.template).toEqual({ id: 'chip', part: 'text' });
  });

  it("makes copies of the inner template when a template's root uses another", () => {
    const small = { content: { kind: 'text', text: '{{words}}' } };
    const big = { use: 'small', with: { words: '{{title}}' }, look: { corners: 4 } };
    const [copy] = expandTemplates([{ id: 'b', use: 'big', with: { title: 'Big' } }], { small, big }).elements;
    expect(copy?.template).toEqual({ id: 'small' });
    expect(copy?.look).toEqual({ corners: 4 });
    expect(copy?.content).toEqual({ kind: 'text', text: 'Big' });
  });

  it('does not rename the link of a template with a child named like itself', () => {
    const task = { content: { kind: 'panel', children: [{ id: 'task', content: { kind: 'text', text: 'x' } }] } };
    const all = byId(expandTemplates([{ id: 'login', use: 'task' }], { task }).elements);
    expect(all.get('login')?.template).toEqual({ id: 'task' });
    expect(all.get('login--task')?.template).toEqual({ id: 'task', part: 'task' });
  });

  it("drops a link a model wrote, or replaces it by the engine's", () => {
    const written = { id: 'x' };
    const withWritten = { content: { kind: 'panel', template: written, children: [{ id: 'inner', template: written, content: { kind: 'text', text: 'x' } }] }, template: written };
    const { elements } = expandTemplates(
      [
        { id: 'plain', template: written, content: { kind: 'panel', children: [{ id: 'kid', template: written, content: { kind: 'text', text: 'k' } }] } },
        { id: 'login', use: 'task', with: loginWith, template: written },
        { id: 'w', use: 'withWritten' },
      ],
      { ...templates, withWritten },
    );
    const all = byId(elements);
    expect('template' in (all.get('plain') ?? {})).toBe(false);
    expect('template' in (all.get('kid') ?? {})).toBe(false);
    expect(all.get('login')?.template).toEqual({ id: 'task' });
    expect(all.get('w')?.template).toEqual({ id: 'withWritten' });
    expect(all.get('w--inner')?.template).toEqual({ id: 'withWritten', part: 'inner' });
  });

  it('gives no link to an element given whole through a slot', () => {
    const holder = { content: { kind: 'panel', children: [{ id: 'q', use: 'score', with: { value: 1 } }, '{{extra}}'] } };
    const extra = { id: 'given', content: { kind: 'text', text: 'Given' } };
    const all = byId(expandTemplates([{ id: 'h', use: 'holder', with: { extra } }], { ...templates, holder }).elements);
    expect(all.get('h--q')?.template).toEqual({ id: 'score' });
    expect(all.get('given')).toBeDefined();
    expect('template' in (all.get('given') ?? {})).toBe(false);
  });

  it('names the copy an element belongs to (templateCopyId)', () => {
    expect(templateCopyId({ id: 'login', template: { id: 'task' } })).toBe('login');
    expect(templateCopyId({ id: 'login--name', template: { id: 'task', part: 'name' } })).toBe('login');
    expect(templateCopyId({ id: 'login--badge--text', template: { id: 'chip', part: 'text' } })).toBe('login--badge');
    expect(templateCopyId({ id: 'plain' })).toBeUndefined();
  });
});
