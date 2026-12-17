import { describe, expect, it } from 'vitest';
import { expandTemplates } from '../free/templates';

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
