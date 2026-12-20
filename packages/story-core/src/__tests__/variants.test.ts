import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_VARIANTS_FIXTURE } from '../fixtures/key-frames-variants';
import { assembleKeyFrames } from '../key-frames/assemble';
import { expandFreeScene } from '../free/helpers';
import { assembleFreeStory } from '../free/story';
import { expandTemplates } from '../free/templates';
import { readVariants, variantDefinitionFaults } from '../free/variants';
import { loadProject } from '../load';
import { sameLook, stateLookOf } from '../look';
import type { Project, StateLook } from '../types';
import { validateProject, variantLookSchema } from '../validate';
import { agentScriptJsonSchema } from '../verbs/script';

type Json = Record<string, unknown>;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const fixtureAnswer = (): Json => clone(KEY_FRAMES_VARIANTS_FIXTURE.answer) as Json;
const STEP = (fixtureAnswer().templates as Json).step as Json;

const ACTIVE: StateLook = { variant: 'active', border: { width: 8, tone: 'accent' }, shadow: 'strong' };
const NUMBER_ACTIVE: StateLook = { variant: 'active', tone: 'accent' };
const DONE: StateLook = { variant: 'done', fill: { tone: 'neutral', strength: 0.35 } };

function looksOf(project: Project, snapshotId: string): Record<string, StateLook> {
  const snapshot = project.story.snapshots.find((one) => one.id === snapshotId);
  if (snapshot === undefined) throw new Error(`No snapshot ${snapshotId}`);
  return Object.fromEntries(Object.entries(snapshot.states).flatMap(([id, state]) => (state.look ? [[id, state.look]] : [])));
}

function assembledFixture(): Project {
  const assembled = assembleKeyFrames(fixtureAnswer(), KEY_FRAMES_VARIANTS_FIXTURE.segments, 'variants');
  expect(assembled.faults).toEqual([]);
  if (assembled.project === null) throw new Error('The fixture did not assemble.');
  return assembled.project;
}

describe('stateLookOf and sameLook', () => {
  it('keeps the name, the tone when set and each look field set', () => {
    expect(stateLookOf('active', { look: { border: { width: 8, tone: 'accent' }, shadow: 'strong' }, tone: 'accent' })).toEqual({ ...ACTIVE, tone: 'accent' });
    expect(stateLookOf('done', { look: { fill: { tone: 'neutral', strength: 0.35 }, corners: 4 } })).toEqual({ ...DONE, corners: 4 });
    expect(Object.keys(stateLookOf('plain', {}))).toEqual(['variant']);
  });

  it('counts missing looks alike and ignores key order', () => {
    expect(sameLook(undefined, null)).toBe(true);
    expect(sameLook(null, ACTIVE)).toBe(false);
    expect(sameLook(ACTIVE, { shadow: 'strong', border: { tone: 'accent', width: 8 }, variant: 'active' })).toBe(true);
  });

  it.each<[string, StateLook]>([
    ['variant', { ...ACTIVE, variant: 'other' }],
    ['tone', { ...ACTIVE, tone: 'accent' }],
    ['border.width', { ...ACTIVE, border: { width: 6, tone: 'accent' } }],
    ['border.tone', { ...ACTIVE, border: { width: 8, tone: 'warning' } }],
    ['fill.tone', { ...ACTIVE, fill: { tone: 'neutral' } }],
    ['fill.strength', { ...DONE, fill: { tone: 'neutral', strength: 0.4 } }],
    ['corners', { ...ACTIVE, corners: 12 }],
    ['shadow', { ...ACTIVE, shadow: 'soft' }],
  ])('a different %s is another look', (field, other) => {
    expect(sameLook(field === 'fill.strength' ? DONE : ACTIVE, other)).toBe(false);
  });
});

const elementWith = (variants: unknown, extra: Json = {}): Json => ({ id: 'card', content: { kind: 'shape', shape: 'rect' }, variants, ...extra });
const faultsOf = (variants: unknown, extra: Json = {}): string[] => variantDefinitionFaults({ elements: [elementWith(variants, extra)] });
const AT = 'Element "card"';

describe('variantDefinitionFaults', () => {
  it('gives no fault for a scene without variants or with good ones', () => {
    expect(variantDefinitionFaults({ elements: [{ id: 'a', content: { kind: 'text', text: 'A' } }] })).toEqual([]);
    expect(faultsOf({ active: { look: { border: { width: 8, tone: 'accent' } }, tone: 'accent' } })).toEqual([]);
  });

  it('rule 1: not an object, or an empty one', () => {
    const text = `${AT}: "variants" must be an object of named looks, as { "active": { "look": { "border": { "width": 8, "tone": "accent" } } } }.`;
    expect(faultsOf('active')).toEqual([text]);
    expect(faultsOf({})).toEqual([text]);
    expect(faultsOf([])).toEqual([text]);
  });

  it('rule 2: a name that is no variant name', () => {
    expect(faultsOf({ '1st': { tone: 'accent' } })).toEqual([`${AT}: variant name "1st" must start with a letter and hold only letters, digits, - and _ (at most 40).`]);
  });

  it('rule 3: a value that is not an object', () => {
    expect(faultsOf({ active: 'bold' })).toEqual([`${AT}: variant "active" must be an object with "look" and "tone".`]);
  });

  it('rule 4: keys other than look and tone, in one fault', () => {
    expect(faultsOf({ active: { content: {}, box: {}, tone: 'accent' } })).toEqual([`${AT}: variant "active": "content", "box" cannot change in a variant; a variant changes "look" and "tone" only.`]);
  });

  it('rule 5: a tone that is no tone', () => {
    expect(faultsOf({ active: { tone: 'gold' } })).toEqual([`${AT}: variant "active": tone "gold" is not a tone; the tones are primary, accent, neutral, surface, ink, positive, warning, negative.`]);
  });

  it('rule 6: a look that is not an object', () => {
    expect(faultsOf({ active: { look: 'bold' } })).toEqual([`${AT}: variant "active": "look" must be an object.`]);
  });

  it('rule 7: look keys a variant cannot change, in one fault', () => {
    expect(faultsOf({ active: { look: { weight: 'bold', surface: 'flat', shadow: 'soft' } } })).toEqual([
      `${AT}: variant "active": look "weight", "surface" cannot change in a variant; it changes "border", "fill", "corners" and "shadow".`,
    ]);
  });

  it('rule 8: a look field its schema refuses', () => {
    const parsed = variantLookSchema.shape.border.safeParse({ width: 50 });
    const message = parsed.success ? '' : parsed.error.issues[0]?.message;
    expect(faultsOf({ active: { look: { border: { width: 50 } } } })).toEqual([`${AT}: variant "active": look "border" is not valid (${message}).`]);
  });

  it('rule 9: a line has no variants', () => {
    expect(variantDefinitionFaults({ elements: [{ id: 'link', content: { kind: 'connector', fromId: 'a', toId: 'b' }, variants: { active: { tone: 'accent' } } }] })).toEqual([
      'Element "link": a line has no variants; its look and tone are the same in every picture.',
    ]);
  });

  it('judges children of elements, template roots and template children', () => {
    const bad = { active: 'bold' };
    const scene = {
      elements: [{ id: 'panel', content: { kind: 'panel', children: [{ id: 'inner', content: { kind: 'text', text: 'A' }, variants: bad }] } }],
      templates: { step: { variants: bad, content: { kind: 'panel', children: [{ id: 'number', content: { kind: 'text', text: '{{n}}' }, variants: bad }] } } },
    };
    expect(variantDefinitionFaults(scene)).toEqual([
      'Element "inner": variant "active" must be an object with "look" and "tone".',
      'Template "step": variant "active" must be an object with "look" and "tone".',
      'Template "step", element "number": variant "active" must be an object with "look" and "tone".',
    ]);
  });

  it('leaves values with slots in a template to be judged after they are filled', () => {
    const scene = { templates: { step: { variants: { active: { tone: '{{tone}}', look: { border: { width: '{{edge}}' } } } }, content: { kind: 'text', text: 'A' } } } };
    expect(variantDefinitionFaults(scene)).toEqual([]);
  });
});

describe('readVariants and expandTemplates', () => {
  const template = { tone: 'primary', variants: { active: { tone: 'accent', look: { shadow: 'strong' } } }, content: { kind: 'panel', children: [{ id: 'number', variants: { active: { tone: 'accent' } }, content: { kind: 'text', text: '{{n}}' } }] } };

  it('gives a copy the template variants, merged by name with its own', () => {
    const { elements } = expandTemplates(
      [
        { id: 'plain', use: 'step', with: { n: '1' } },
        { id: 'more', use: 'step', with: { n: '2' }, variants: { done: { tone: 'neutral' } } },
        { id: 'own', use: 'step', with: { n: '3' }, variants: { active: { tone: 'warning' } } },
      ],
      { step: template },
    );
    expect(elements[0]?.variants).toEqual(template.variants);
    expect(elements[1]?.variants).toEqual({ ...template.variants, done: { tone: 'neutral' } });
    expect(elements[2]?.variants).toEqual({ active: { tone: 'warning' } });
  });

  it('reads the variants of copies and their parts by id', () => {
    const { elements } = expandTemplates([{ id: 'login', use: 'step', with: { n: '1' }, variants: { active: { tone: 'warning' } } }], { step: template });
    const read = readVariants(elements);
    expect(read.faults).toEqual([]);
    expect(read.variants.get('login')).toEqual({ active: { tone: 'warning' } });
    expect(read.variants.get('login--number')).toEqual({ active: { tone: 'accent' } });
  });

  it('faults a variant a slot made wrong', () => {
    const slotted = { variants: { active: { tone: '{{tone}}' } }, content: { kind: 'text', text: 'A' } };
    expect(variantDefinitionFaults({ templates: { step: slotted } })).toEqual([]);
    const { elements } = expandTemplates([{ id: 'login', use: 'step', with: { tone: 'gold' } }], { step: slotted });
    const read = readVariants(elements);
    expect(read.faults).toHaveLength(1);
    expect(read.faults[0]).toMatch(/^Element "login": variant "active" is not valid after its slots are filled \(.+\)\.$/);
  });
});

describe('the variants fixture assembled', () => {
  const project = assembledFixture();

  it('stores the looks its frames pick and no other', () => {
    expect(looksOf(project, 'k1')).toEqual({});
    expect(looksOf(project, 'k2')).toEqual({ packed: ACTIVE, 'packed--number': NUMBER_ACTIVE });
    expect(looksOf(project, 'k3')).toEqual({ packed: DONE, shipped: ACTIVE, 'shipped--number': NUMBER_ACTIVE });
  });

  it('stores no variants on snapshots', () => {
    for (const snapshot of project.story.snapshots) expect(Object.keys(snapshot)).not.toContain('variants');
  });

  it('keeps every look through a stored project, and refuses bad looks', () => {
    const loaded = loadProject(JSON.stringify(project));
    expect(looksOf(loaded, 'k3')).toEqual(looksOf(project, 'k3'));
    const bad: Array<Record<string, unknown>> = [{ ...ACTIVE, weight: 'bold' }, { border: { width: 8 } }, { variant: '1st' }, { variant: 'active', border: { width: 50 } }];
    for (const look of bad) {
      const copy = clone(project);
      const state = copy.story.snapshots[1]?.states.packed;
      if (state === undefined) throw new Error('No state of packed in k2');
      Object.assign(state, { look });
      const result = validateProject(copy);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.issues.some((issue) => issue.startsWith('story.snapshots.'))).toBe(true);
    }
  });

  it('keeps variants out of the script agent schema', () => {
    const text = JSON.stringify(agentScriptJsonSchema());
    expect(text).not.toContain('"variants"');
    // A card's own `variant` (its layout) is the only one.
    expect(text.split('"variant":').slice(1).every((after) => after.startsWith('{"type":"string","enum":["icon-left"'))).toBe(true);
  });
});

/** A one-picture story of two steps and a heading, the picture's extra fields and the template's extra variants given. */
function onePicture(extra: Json, numberVariants?: Json): Json {
  const step = clone(STEP);
  if (numberVariants) {
    const children = (step.content as Json).children as Json[];
    const number = children[0] as Json;
    number.variants = { ...(number.variants as Json), ...numberVariants };
  }
  return {
    title: 'One',
    templates: { step },
    elements: [
      { id: 'heading', content: { kind: 'text', text: 'Steps', style: 'title', align: 'center' } },
      { id: 'packed', use: 'step', with: { number: '01', label: 'Packed' } },
      { id: 'shipped', use: 'step', with: { number: '02', label: 'Shipped' } },
      { id: 'delivered', use: 'step', with: { number: '03', label: 'Delivered' } },
    ],
    snapshots: [
      {
        id: 'p1',
        title: 'One',
        kind: 'key',
        areas: { template: 'header-main' },
        contents: { header: { ids: ['heading'] }, main: { free: { packed: { x: 0, y: 0.1, width: 0.45, height: 0.8 }, shipped: { x: 0.55, y: 0.1, width: 0.45, height: 0.8 } } } },
        ...extra,
      },
    ],
    transitions: [],
    scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
  };
}
const ONE_SEGMENT = [{ id: 's1', text: 'Two steps of an order.' }];
const storyOf = (answer: Json) => assembleFreeStory(answer, ONE_SEGMENT, 'one', { faults: 'stills', requirePanelTypes: false });
const WHERE = 'Snapshot "p1"';

describe('what a picture picks', () => {
  it.each<[string, unknown, string]>([
    ['not an object', 'active', `${WHERE}: "variants" must be an object of element ids and variant names, as { "call": "active" }.`],
    ['a value that is no name', { packed: 1 }, `${WHERE}: variants: "packed" must name a variant, as "active".`],
    ['an unknown id with a guess', { pakced: 'active' }, `${WHERE}: variants names "pakced", which is no element; did you mean "packed"?`],
    ['an unknown id without a guess', { zzzzzzzz: 'active' }, `${WHERE}: variants names "zzzzzzzz", which is no element.`],
    ['a variant no element has', { packed: 'big' }, `${WHERE}: variants: "packed" has no variant "big"; its variants are active, done.`],
    ['an element without variants', { heading: 'active' }, `${WHERE}: variants: "heading" has no variant "active"; it has no variants: write "variants" on it or on its template.`],
    ['an element the picture does not show', { delivered: 'active' }, `${WHERE}: variants names "delivered", which this picture does not show.`],
  ])('faults %s', (_, variants, fault) => {
    expect(storyOf(onePicture({ variants })).faults).toContain(fault);
  });

  it('gives a part named beside its copy the variant it is named with', () => {
    const story = storyOf(onePicture({ variants: { packed: 'active', 'packed--number': 'done' } }, { done: { tone: 'neutral' } }));
    if (story.project === null) throw new Error(story.faults.join('\n'));
    expect(looksOf(story.project, 'p1')).toEqual({ packed: ACTIVE, 'packed--number': { variant: 'done', tone: 'neutral' } });
  });
});

const transition = (id: string, from: string, to: string) => ({ id, fromSnapshotId: from, toSnapshotId: to, durationSeconds: 1, ease: 'settle' });

/** A free scene of the steps and the heading (which has a variant of its own), as the pin and texts tests write one. */
function scene(snapshots: Json[]): Json {
  const ids = snapshots.map((snapshot) => String(snapshot.id));
  return {
    title: 'Variants',
    mode: 'free',
    templates: { step: clone(STEP) },
    elements: [
      { id: 'heading', variants: { loud: { tone: 'accent' } }, content: { kind: 'text', text: 'Steps of an order', style: 'title', align: 'left' } },
      { id: 'packed', use: 'step', with: { number: '01', label: 'Packed' } },
      { id: 'shipped', use: 'step', with: { number: '02', label: 'Shipped' } },
    ],
    snapshots: snapshots.map((snapshot) => ({ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot })),
    beats: ids.map((snapshotId, index) => ({ id: `b${index + 1}`, snapshotId, speechSegmentId: `s${index + 1}`, ...(ids.length === 1 ? { moreSegmentIds: ['s2'] } : {}) })),
    transitions: ids.slice(1).map((id, index) => transition(`t${index + 1}`, ids[index] as string, id)),
  };
}

function expanded(snapshots: Json[]) {
  const result = expandFreeScene(scene(snapshots));
  const pictures = (result.scene.snapshots as Json[]) ?? [];
  const looks = (id: string): Record<string, unknown> =>
    Object.fromEntries(Object.entries((pictures.find((one) => one.id === id)?.states ?? {}) as Record<string, Json>).flatMap(([key, state]) => (state.look ? [[key, state.look]] : [])));
  return { ...result, pictures, looks };
}

const headerMain = (id: string, main: string[], extra: Json = {}): Json => ({ id, areas: { template: 'header-main' }, contents: { header: { ids: ['heading'] }, main: { ids: main } }, ...extra });

describe('looks on every picture of a snapshot, and only there', () => {
  it('puts the looks on every step picture of a reveal', () => {
    const { faults, pictures } = expanded([headerMain('p1', ['packed', 'shipped'], { reveal: 'one by one', variants: { packed: 'active' } })]);
    expect(faults).toEqual([]);
    expect(pictures.length).toBeGreaterThan(1);
    for (const picture of pictures) expect(((picture.states as Record<string, Json>).packed ?? {}).look).toEqual(ACTIVE);
  });

  it('keeps the look of a header that stays out of the next picture', () => {
    const { faults, looks } = expanded([headerMain('p1', ['packed'], { variants: { heading: 'loud' } }), headerMain('p2', ['shipped'])]);
    expect(faults).toEqual([]);
    expect(looks('p1')).toEqual({ heading: { variant: 'loud', tone: 'accent' } });
    expect(looks('p2')).toEqual({});
  });

  it('keeps the look of a pinned element out of the next picture', () => {
    const { faults, looks } = expanded([
      { id: 'p1', areas: { template: 'main' }, contents: { main: { arrange: 'center', ids: ['packed'], size: 0.8 } } },
      { id: 'p2', areas: { template: 'header-main-footer' }, contents: { header: { ids: ['heading'] }, main: { ids: ['shipped'] } }, pin: { ids: ['packed'] }, variants: { packed: 'active' } },
      { id: 'p3', areas: { template: 'header-main-footer' }, contents: { header: { ids: ['heading'] }, main: { ids: ['shipped'] } } },
    ]);
    expect(faults).toEqual([]);
    expect(looks('p2').packed).toEqual(ACTIVE);
    expect(looks('p3')).toEqual({});
  });

  it('gives a text version the look of its text', () => {
    const { faults, looks } = expanded([headerMain('p1', ['packed']), headerMain('p2', ['shipped'], { texts: { heading: 'Two steps of an order' }, variants: { heading: 'loud' } })]);
    expect(faults).toEqual([]);
    expect(looks('p2')).toEqual({ 'heading--text-2': { variant: 'loud', tone: 'accent' } });
  });
});

describe('review round 1 (TT P5.fix)', () => {
  it('does not fault a slotted variant again when the written variants are already faulted', () => {
    const scene = {
      templates: { step: { variants: { active: { tone: '{{tone}}' }, bad: 'bold' }, content: { kind: 'text', text: 'A' } } },
      elements: [{ id: 'one', use: 'step', with: { tone: 'gold' } }],
      snapshots: [{ id: 'p1', title: 'One', states: { one: { x: 0, y: 0, width: 100, height: 50, opacity: 1 } } }],
      beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }],
      transitions: [],
    };
    const { faults } = expandFreeScene(scene);
    expect(faults).toEqual(['Template "step": variant "bad" must be an object with "look" and "tone".']);
  });

  it('faults variants on a copy of a line template', () => {
    const { elements } = expandTemplates([{ id: 'line', use: 'link', variants: { active: { tone: 'accent' } } }], { link: { content: { kind: 'connector', fromId: 'a', toId: 'b' } } });
    expect(variantDefinitionFaults({ elements: [{ id: 'line', use: 'link', variants: { active: { tone: 'accent' } } }] })).toEqual([]);
    const read = readVariants(elements);
    expect(read.faults).toEqual(['Element "line": a line has no variants; its look and tone are the same in every picture.']);
    expect(read.variants.has('line')).toBe(false);
  });

  it('faults a look written in states and points to variants', () => {
    const story = storyOf(onePicture({ states: { packed: { look: { variant: 'active' } } } }));
    expect(story.faults).toContain(`${WHERE}: states: "packed" writes "look"; a picture picks a look with "variants": { "packed": "<variant>" }.`);
    expect(story.faults.some((fault) => fault.includes('story.snapshots'))).toBe(false);
  });
});
