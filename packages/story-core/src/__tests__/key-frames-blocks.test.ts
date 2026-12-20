import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, type KeyFramesFixture } from '../fixtures/key-frames';
import { KEY_FRAMES_BLOCKS_FIXTURE } from '../fixtures/key-frames-blocks';
import { assembleKeyFrames } from '../key-frames/assemble';
import { buildingBlocks, type BuildingBlock } from '../key-frames/blocks';
import type { Element, Project } from '../types';

type Json = Record<string, unknown>;

function assemble(fixture: KeyFramesFixture, answer: unknown = fixture.answer): { project: Project; blocks: BuildingBlock[]; sheetBlocks: BuildingBlock[] } {
  const assembled = assembleKeyFrames(answer, fixture.segments, 'blocks');
  if (assembled.project === null || assembled.sheet === null) throw new Error('The fixture did not assemble.');
  return { project: assembled.project, blocks: buildingBlocks(answer, assembled.project), sheetBlocks: assembled.sheet.blocks };
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const idsOf = (blocks: readonly BuildingBlock[]): string[] => blocks.map((block) => block.id);
const blockOf = (blocks: readonly BuildingBlock[], id: string): BuildingBlock | undefined => blocks.find((block) => block.id === id);

/** A copy of the project with the edit applied to it; the input is not changed. */
function edited(project: Project, edit: (copy: Project) => void): Project {
  const copy = clone(project);
  edit(copy);
  return copy;
}
const addElement = (copy: Project, element: Element): void => void copy.story.elements.push(element);
const stateIn = (copy: Project, snapshotId: string): Project['story']['snapshots'][number]['states'] => {
  const snapshot = copy.story.snapshots.find((one) => one.id === snapshotId);
  if (snapshot === undefined) throw new Error(`No snapshot ${snapshotId}`);
  return snapshot.states;
};

const steps = assemble(KEY_FRAMES_BLOCKS_FIXTURE);
const ALL = ['k1', 'k2', 'k3'];

describe('buildingBlocks on the blocks fixture', () => {
  it('lists templates, then recurring elements, then drawings', () => {
    expect(idsOf(steps.blocks)).toEqual(['template:step', 'template:ring', 'element:heading', 'element:pen', 'element:star']);
    expect(steps.blocks.map((block) => block.group)).toEqual(['templates', 'templates', 'recurring', 'drawings', 'drawings']);
  });

  it('reads a template block in full', () => {
    expect(blockOf(steps.blocks, 'template:step')).toEqual({
      kind: 'template',
      id: 'template:step',
      group: 'templates',
      templateId: 'step',
      name: 'step',
      frames: ALL,
      reaches: ALL,
      reachElementIds: ['brief', 'brief--number', 'brief--label', 'call', 'call--number', 'call--label', 'offer', 'offer--number', 'offer--label'],
      elementIds: ['brief', 'brief--number', 'brief--label', 'call', 'call--number', 'call--label', 'offer', 'offer--number', 'offer--label'],
      copies: [
        { elementId: 'brief', name: 'The brief step', role: 'Where every hire starts.', frames: ALL },
        { elementId: 'call', name: 'call', frames: ALL },
        { elementId: 'offer', name: 'offer', frames: ALL },
      ],
      still: { elementId: 'brief', snapshotId: 'k1' },
    });
    expect('role' in (blockOf(steps.blocks, 'template:step') as object)).toBe(false);
  });

  it('reads the ring template with its one copy', () => {
    expect(blockOf(steps.blocks, 'template:ring')).toMatchObject({
      copies: [{ elementId: 'brief-ring', name: 'brief-ring', frames: ['k2'] }],
      frames: ['k2'],
      still: { elementId: 'brief-ring', snapshotId: 'k2' },
    });
  });

  it('reads the heading, the pen and the custom icon', () => {
    expect(blockOf(steps.blocks, 'element:heading')).toMatchObject({ shows: 'other', name: 'Three steps to a hire', frames: ALL, elementIds: ['heading'], still: { elementId: 'heading', snapshotId: 'k1' } });
    expect(blockOf(steps.blocks, 'element:pen')).toMatchObject({ shows: 'drawing', frames: ['k2'] });
    expect(blockOf(steps.blocks, 'element:star')).toMatchObject({ shows: 'drawing', frames: ['k3'], reaches: ['k3'] });
  });

  it('gives the same blocks for a project made before P3 (no template links)', () => {
    const old = edited(steps.project, (copy) => copy.story.elements.forEach((element) => void delete element.template));
    const blocks = buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, old);
    expect(blocks.filter((block) => block.kind === 'template')).toEqual(steps.blocks.filter((block) => block.kind === 'template'));
  });

  it('reads a nested copy as a block of its own, with no close-up', () => {
    const project = edited(steps.project, (copy) => {
      addElement(copy, { id: 'brief--badge', parentId: 'brief', template: { id: 'chip' }, content: { kind: 'text', text: 'New', style: 'caption' } });
      stateIn(copy, 'k1')['brief--badge'] = { x: 0, y: 0, width: 0.3, height: 0.2, opacity: 1 };
    });
    const blocks = buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, project);
    expect(blockOf(blocks, 'template:chip')).toMatchObject({ copies: [{ elementId: 'brief--badge' }], frames: ['k1'], still: null });
    expect((blockOf(blocks, 'template:step') as BuildingBlock).elementIds).toContain('brief--badge');
  });

  it('reaches every element that uses a custom icon of the block', () => {
    const project = edited(steps.project, (copy) => {
      addElement(copy, { id: 'star-2', content: { kind: 'icon', icon: 'custom:star', shape: 'circle' } });
      stateIn(copy, 'k1')['star-2'] = { x: 0, y: 0, width: 100, height: 100, opacity: 1 };
    });
    const blocks = buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, project);
    expect(blockOf(blocks, 'element:star')).toMatchObject({ frames: ['k3'], reaches: ['k1', 'k3'], reachElementIds: ['star', 'star-2'] });
    expect(blockOf(blocks, 'element:star-2')).toBeUndefined();
  });

  it('counts a text version as the text', () => {
    const answer = clone(KEY_FRAMES_BLOCKS_FIXTURE.answer) as Json;
    const k3 = (answer.snapshots as Json[])[2] as Json;
    k3.texts = { heading: 'The offer' };
    const { project, blocks } = assemble(KEY_FRAMES_BLOCKS_FIXTURE, answer);
    expect(project.story.elements.some((element) => element.id === 'heading--text-2')).toBe(true);
    expect(blockOf(blocks, 'element:heading')).toMatchObject({ frames: ALL });
  });

  it('never lists an area backdrop', () => {
    const answer = clone(KEY_FRAMES_BLOCKS_FIXTURE.answer) as Json;
    const k1 = (answer.snapshots as Json[])[0] as Json;
    (k1.areas as Json).show = { main: { fill: 'neutral', strength: 0.09 } };
    const { project, blocks } = assemble(KEY_FRAMES_BLOCKS_FIXTURE, answer);
    expect(project.story.elements.some((element) => element.id === 'main--area')).toBe(true);
    expect(blocks.flatMap((block) => block.elementIds)).not.toContain('main--area');
  });

  it('puts a drawing seen in two frames among the recurring elements', () => {
    const project = edited(steps.project, (copy) => {
      stateIn(copy, 'k3').pen = clone(stateIn(copy, 'k2').pen) as never;
    });
    expect(blockOf(buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, project), 'element:pen')).toMatchObject({ group: 'recurring', shows: 'drawing', frames: ['k2', 'k3'] });
  });

  it('counts only an opacity above 0.01 as seen', () => {
    const project = edited(steps.project, (copy) => {
      const state = stateIn(copy, 'k3').star;
      if (state !== undefined) state.opacity = 0.01;
    });
    expect(blockOf(buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, project), 'element:star')).toBeUndefined();
  });

  it('skips a key visual that does not read and a second one for the same element', () => {
    const answer = clone(KEY_FRAMES_BLOCKS_FIXTURE.answer) as Json;
    answer.keyVisuals = [
      { id: 'BAD ID', name: 'x', role: 'x', elementId: 'heading' },
      { id: 'first', name: 'First name', role: 'First role', elementId: 'brief' },
      { id: 'second', name: 'Second name', role: 'Second role', elementId: 'brief' },
      { id: 'nothing', name: 'Nothing', role: 'No block', elementId: 'brief--number' },
    ];
    const blocks = buildingBlocks(answer, steps.project);
    expect(idsOf(blocks)).toEqual(idsOf(steps.blocks));
    expect(blockOf(blocks, 'template:step')).toMatchObject({ copies: [{ name: 'First name', role: 'First role' }, { name: 'call' }, { name: 'offer' }] });
    expect(blockOf(blocks, 'element:heading')).toMatchObject({ name: 'Three steps to a hire' });
  });

  it('shortens a text name over 60 characters to its first 59 and an ellipsis', () => {
    const long = 'x'.repeat(80);
    const project = edited(steps.project, (copy) => {
      const heading = copy.story.elements.find((element) => element.id === 'heading');
      if (heading?.content.kind === 'text') heading.content.text = long;
    });
    expect(blockOf(buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, project), 'element:heading')?.name).toBe(`${'x'.repeat(59)}…`);
  });

  it.each([null, 'x'])('reads %j as an answer with no elements: only the template blocks of the links', (answer) => {
    expect(idsOf(buildingBlocks(answer, steps.project))).toEqual(['template:step', 'template:ring']);
  });

  it('gives no block, and no error, for an element written but missing from the project', () => {
    const answer = clone(KEY_FRAMES_BLOCKS_FIXTURE.answer) as Json;
    (answer.elements as Json[]).push({ id: 'ghost', content: { kind: 'text', text: 'Boo', style: 'caption' } });
    expect(idsOf(buildingBlocks(answer, steps.project))).toEqual(idsOf(steps.blocks));
  });

  it('is deterministic and never changes its inputs', () => {
    const answerBefore = JSON.stringify(KEY_FRAMES_BLOCKS_FIXTURE.answer);
    const projectBefore = JSON.stringify(steps.project);
    expect(buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, steps.project)).toEqual(buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, steps.project));
    expect([JSON.stringify(KEY_FRAMES_BLOCKS_FIXTURE.answer), JSON.stringify(steps.project)]).toEqual([answerBefore, projectBefore]);
  });

  it('is what the sheet carries', () => {
    expect(steps.sheetBlocks).toEqual(buildingBlocks(KEY_FRAMES_BLOCKS_FIXTURE.answer, steps.project));
  });
});

describe('buildingBlocks on the other fixtures', () => {
  it('parcel: three recurring elements, then the house as an icon; the figure is no block', () => {
    const { blocks } = assemble(KEY_FRAMES_FIXTURES.parcel);
    expect(blocks.map((block) => [block.id, block.group, block.name])).toEqual([
      ['element:warehouse', 'recurring', 'The warehouse'],
      ['element:parcel', 'recurring', 'The parcel'],
      ['element:title', 'recurring', 'From shelf to door'],
      ['element:house', 'drawings', 'house'],
    ]);
    expect(blockOf(blocks, 'element:house')).toMatchObject({ shows: 'icon' });
    expect(blockOf(blocks, 'element:warehouse')).toMatchObject({ role: 'Where every order starts.' });
    expect(blockOf(blocks, 'element:on-time')).toBeUndefined();
  });

  it('shops: key-visual elements first in their order, then the third shop; the labels are no blocks', () => {
    const { blocks } = assemble(KEY_FRAMES_FIXTURES.shops);
    expect(blocks.map((block) => [block.id, block.name])).toEqual([
      ['element:shop-old', 'The old town shop'],
      ['element:shop-station', 'The station shop'],
      ['element:shop-market', 'shop-market'],
    ]);
    expect(blocks.every((block) => block.group === 'recurring')).toBe(true);
  });
});
