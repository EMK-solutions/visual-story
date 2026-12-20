import { describe, expect, it } from 'vitest';
import { assembleFreeScene } from '../free/assemble';
import { assembleFreeStory } from '../free/story';
import { templateCopyId } from '../free/templates';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { loadProject } from '../load';
import { DEMO_FRAME, SCHEMA_VERSION, type Element, type Project } from '../types';
import { validateProject } from '../validate';
import { agentScriptJsonSchema } from '../verbs/script';

type Json = Record<string, unknown>;

const segments = [{ id: 's1', text: 'Four steps.' }];

/** A card with an icon and a name; three copies of it. */
const card = {
  tone: 'primary',
  content: {
    kind: 'panel',
    type: 'card',
    width: 320,
    height: 240,
    paper: 'dark',
    children: [
      { id: 'icon', content: { kind: 'icon', icon: '{{icon}}', shape: 'circle' }, box: { x: 110, y: 20, width: 100, height: 100 } },
      { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: 'center' }, box: { x: 20, y: 140, width: 280, height: 80 } },
    ],
  },
};
/** A panel made by the `item` preset: its title and caption come from the preset. */
const tile = { tone: 'accent', content: { kind: 'panel', type: 'card', preset: 'item', width: 320, height: 240, icon: 'lucide:flag', title: '{{title}}', caption: '{{caption}}' } };
/** A card whose `head` part is a preset panel. */
const headed = {
  tone: 'primary',
  content: {
    kind: 'panel',
    type: 'card',
    width: 320,
    height: 240,
    paper: 'dark',
    children: [{ id: 'head', content: { kind: 'panel', type: 'tile', preset: 'item', width: 280, height: 200, icon: 'lucide:star', title: '{{title}}', caption: 'Step' }, box: { x: 20, y: 20, width: 280, height: 200 } }],
  },
};

const title = { id: 'title', content: { kind: 'text', text: 'Four steps', style: 'title', align: 'left' } };
const copies = [
  { id: 'a', use: 'card', with: { icon: 'lucide:box', name: 'Order' } },
  { id: 'b', use: 'card', with: { icon: 'lucide:truck', name: 'Ship' } },
  { id: 'c', use: 'card', with: { icon: 'lucide:house', name: 'Deliver' } },
  { id: 'p', use: 'tile', with: { title: 'Done', caption: 'On time' } },
];
const picture = { id: 'p1', title: 'Steps', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['a', 'b', 'c', 'p'] } } };

function answer(elements: Json[] = [title, ...copies], templates: Json = { card, tile }): Json {
  return {
    title: 'Steps',
    templates,
    elements,
    snapshots: [{ ...picture, contents: { ...picture.contents, main: { arrange: 'row', ids: elements.slice(1).map((element) => String(element.id)) } } }],
    scenes: [{ id: 'main', title: 'Steps', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
    transitions: [],
  };
}

const linkOf = (project: Project | null, id: string) => project?.story.elements.find((element) => element.id === id)?.template;
const links = (project: Project | null): Record<string, unknown> => Object.fromEntries((project?.story.elements ?? []).map((element) => [element.id, element.template]));

describe('copies keep their template through assembly (TT P3.2)', () => {
  it('links copies, their parts and the children of a preset in a story', () => {
    const { project, faults } = assembleFreeStory(answer(), segments, 'steps');
    expect(faults).toEqual([]);
    expect(linkOf(project, 'a')).toEqual({ id: 'card' });
    expect(linkOf(project, 'a--icon')).toEqual({ id: 'card', part: 'icon' });
    expect(linkOf(project, 'a--name')).toEqual({ id: 'card', part: 'name' });
    expect(linkOf(project, 'c--name')).toEqual({ id: 'card', part: 'name' });
    expect(linkOf(project, 'p')).toEqual({ id: 'tile' });
    expect(linkOf(project, 'p--title')).toEqual({ id: 'tile', part: 'title' });
    expect(linkOf(project, 'p--caption')).toEqual({ id: 'tile', part: 'caption' });
    expect(linkOf(project, 'title')).toBeUndefined();
  });

  it('links the children of a preset panel that is a part of a template', () => {
    const { project, faults } = assembleFreeStory(answer([title, { id: 'c', use: 'headed', with: { title: 'Plan' } }], { headed }), segments, 'headed');
    expect(faults).toEqual([]);
    expect(linkOf(project, 'c--head')).toEqual({ id: 'headed', part: 'head' });
    const inner = project?.story.elements.find((element) => element.id === 'c--head--title');
    expect(inner?.template).toEqual({ id: 'headed', part: 'head--title' });
    expect(inner && templateCopyId(inner)).toBe('c');
  });

  it('keeps the links in a mixed-mode scene', () => {
    const { scenes: _scenes, ...rest } = answer();
    const scene = { ...rest, mode: 'free', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] };
    const story = assembleFreeStory(answer(), segments, 'steps').project;
    const { project, faults } = assembleFreeScene(scene, segments, 'steps');
    expect(faults).toEqual([]);
    expect(links(project)).toEqual(links(story));
  });

  it('links a copy in a storyboard and keeps its faults', () => {
    const fixture = KEY_FRAMES_FIXTURES.parcel;
    const plain = JSON.parse(JSON.stringify(fixture.answer)) as Json;
    const written = JSON.parse(JSON.stringify(fixture.answer)) as Json;
    const elements = written.elements as Json[];
    const index = elements.findIndex((element) => element.id === 'on-time');
    const { id: _id, ...kpi } = elements[index] as Json;
    elements[index] = { id: 'on-time', use: 'kpi' };
    written.templates = { kpi };
    const before = assembleKeyFrames(plain, fixture.segments, 'parcel');
    const after = assembleKeyFrames(written, fixture.segments, 'parcel');
    expect(linkOf(after.project, 'on-time')).toEqual({ id: 'kpi' });
    expect(after.faults).toEqual(before.faults);
  });

  it('keeps every link through a stored project', () => {
    const { project } = assembleFreeStory(answer(), segments, 'steps');
    if (!project) throw new Error('no project');
    expect(links(loadProject(JSON.stringify(project)))).toEqual(links(project));
  });
});

/** A project of one element with the given `template` value. */
function withLink(template: unknown): unknown {
  const element: Json = { id: 'card', content: { kind: 'icon', icon: 'lucide:box' }, template };
  const project: Project = {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'One.' }] },
    story: {
      id: 'one',
      elements: [element as unknown as Element],
      snapshots: [{ id: 'a', title: 'A', states: { card: { x: 0, y: 0, width: 10, height: 10, opacity: 1 } } }],
      sceneIds: ['s1'],
      scenes: { s1: { id: 's1', title: 'Only', beats: [{ id: 'b1', snapshotId: 'a', speechSegmentId: 's1' }] } },
      transitions: [],
    },
  };
  return project;
}

describe('the stored link (TT P3.2)', () => {
  it.each([[{ id: 'card' }], [{ id: 'card', part: 'name' }]])('accepts and keeps %j', (template) => {
    const result = validateProject(withLink(template));
    expect(result.ok).toBe(true);
    expect(result.ok && result.project.story.elements[0]?.template).toEqual(template);
  });

  it.each([[{ id: '' }], [{ id: 'card', part: 3 }], [{ id: 'card', extra: 1 }], ['card']])('refuses %j', (template) => {
    const result = validateProject(withLink(template));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues.some((issue) => issue.startsWith('story.elements.0.template'))).toBe(true);
  });

  it('is not part of the schema a script agent is given', () => {
    expect(JSON.stringify(agentScriptJsonSchema())).not.toContain('"template"');
  });
});
