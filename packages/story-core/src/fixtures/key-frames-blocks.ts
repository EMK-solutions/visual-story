import type { FreeSegment } from '../free/faults';
import type { KeyFramesFixture } from './key-frames';

/**
 * A storyboard answer with every kind of building block (TT P4): a card template with three copies (one named by a key visual),
 * a drawing template, a heading in every frame, a drawing and a custom icon in one frame each. Plain data, as a model would
 * answer; assembles without faults.
 */

const segmentsOf = (texts: readonly string[]): FreeSegment[] => texts.map((text, index) => ({ id: `s${index + 1}`, text }));
const beat = (id: string, snapshotId: string, speechSegmentId: string): Record<string, unknown> => ({ id, snapshotId, speechSegmentId });
const slot = (x: number, width = 0.3): Record<string, number> => ({ x, y: 0.1, width, height: 0.8 });

const HEADER_RAIL = { template: ['header', 'main', 'rail'], rows: ['auto', '1fr', '30%'] };
const RAIL = { free: { brief: slot(0), call: slot(0.35), offer: slot(0.7) } };

export const KEY_FRAMES_BLOCKS_FIXTURE: KeyFramesFixture = {
  segments: segmentsOf(['Every hire goes through three steps.', 'It starts when the manager writes the brief.', 'It ends with the offer to the best candidate.']),
  scenes: [{ title: 'Three steps', description: 'The three steps of a hire, then the first and the last up close.', first: 1, last: 3 }],
  answer: {
    title: 'Three steps',
    keyVisuals: [{ id: 'brief-step', name: 'The brief step', role: 'Where every hire starts.', elementId: 'brief' }],
    templates: {
      step: {
        tone: 'primary',
        content: {
          kind: 'panel',
          type: 'card',
          width: 320,
          height: 210,
          paper: 'dark',
          children: [
            { id: 'number', content: { kind: 'text', text: '{{number}}', style: 'caption', align: 'center' }, box: { x: 20, y: 20, width: 280, height: 60 } },
            { id: 'label', content: { kind: 'text', text: '{{label}}', style: 'title', align: 'center' }, box: { x: 20, y: 90, width: 280, height: 90 } },
          ],
        },
      },
      ring: {
        content: {
          kind: 'drawing',
          width: 320,
          height: 210,
          parts: [{ tag: 'rect', attrs: { x: 4, y: 4, width: 312, height: 202, rx: 20, fill: 'none', stroke: '{{stroke}}', strokeWidth: 8 } }],
        },
      },
    },
    icons: { star: { viewBox: '0 0 24 24', paths: ['M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z'], strokeWidth: 2 } },
    elements: [
      { id: 'heading', content: { kind: 'text', text: 'Three steps to a hire', style: 'title', align: 'center' } },
      { id: 'brief', use: 'step', with: { number: '01', label: 'Brief' } },
      { id: 'call', use: 'step', with: { number: '02', label: 'Call' } },
      { id: 'offer', use: 'step', with: { number: '03', label: 'Offer' } },
      {
        id: 'pen',
        content: {
          kind: 'drawing',
          width: 200,
          height: 200,
          parts: [{ tag: 'path', attrs: { d: 'M30 170L170 30', fill: 'none', stroke: 'tone:accent', strokeWidth: 10, strokeLinecap: 'round' } }],
        },
      },
      { id: 'brief-ring', use: 'ring', with: { stroke: 'tone:warning' } },
      { id: 'star', tone: 'accent', content: { kind: 'icon', icon: 'custom:star', shape: 'circle' } },
    ],
    snapshots: [
      {
        id: 'k1',
        title: 'Three steps',
        areas: { template: 'header-main' },
        contents: { header: { ids: ['heading'] }, main: { free: { brief: slot(0), call: slot(0.35), offer: slot(0.7) } } },
      },
      {
        id: 'k2',
        title: 'The brief',
        areas: HEADER_RAIL,
        contents: {
          header: { ids: ['heading'] },
          main: { arrange: 'center', ids: ['pen'], size: 0.8 },
          rail: { free: { ...RAIL.free, 'brief-ring': slot(0) } },
        },
        hint: { moves: ['move', 'build'], text: 'The steps slide down, the first gets a ring and a pen appears above them.', keeps: ['heading', 'brief', 'call', 'offer'] },
      },
      {
        id: 'k3',
        title: 'The offer',
        areas: HEADER_RAIL,
        contents: { header: { ids: ['heading'] }, main: { arrange: 'center', ids: ['star'], size: 0.6 }, rail: RAIL },
        hint: { moves: ['replace'], text: 'A star takes the place of the pen and the ring goes.', keeps: ['heading', 'brief', 'call', 'offer'] },
      },
    ],
    scenes: [{ id: 'steps', title: 'Three steps', beats: [beat('b1', 'k1', 's1'), beat('b2', 'k2', 's2'), beat('b3', 'k3', 's3')] }],
  },
};
