import type { FreeSegment } from '../free/faults';
import type { KeyFramesFixture } from './key-frames';

/**
 * A storyboard answer whose frames mark one of three copies with a variant (TT P5): a step template with the variants
 * `active` (an accent edge and a strong shadow; its number turns accent) and `done` (a quiet fill). Plain data, as a model
 * would answer; assembles without faults.
 */

const segmentsOf = (texts: readonly string[]): FreeSegment[] => texts.map((text, index) => ({ id: `s${index + 1}`, text }));
const beat = (id: string, snapshotId: string, speechSegmentId: string): Record<string, unknown> => ({ id, snapshotId, speechSegmentId });
const slot = (x: number, width = 0.3): Record<string, number> => ({ x, y: 0.1, width, height: 0.8 });

const HEADER_RAIL = { template: ['header', 'main', 'rail'], rows: ['auto', '1fr', '30%'] };
const STEPS = { packed: slot(0), shipped: slot(0.35), delivered: slot(0.7) };
const KEEPS = ['heading', 'packed', 'shipped', 'delivered'];

export const KEY_FRAMES_VARIANTS_FIXTURE: KeyFramesFixture = {
  segments: segmentsOf(['Every order goes through three steps.', 'First it is packed.', 'Then a truck takes it to the door.']),
  scenes: [{ title: 'Three steps', description: 'The steps of an order, the one being spoken marked.', first: 1, last: 3 }],
  answer: {
    title: 'Three steps',
    keyVisuals: [{ id: 'order-step', name: 'A step of an order', role: 'Marked while it is spoken.', elementId: 'packed' }],
    templates: {
      step: {
        tone: 'primary',
        variants: {
          active: { look: { border: { width: 8, tone: 'accent' }, shadow: 'strong' } },
          done: { look: { fill: { tone: 'neutral', strength: 0.35 } } },
        },
        content: {
          kind: 'panel',
          type: 'card',
          width: 320,
          height: 210,
          paper: 'dark',
          children: [
            { id: 'number', variants: { active: { tone: 'accent' } }, content: { kind: 'text', text: '{{number}}', style: 'caption', align: 'center' }, box: { x: 20, y: 20, width: 280, height: 60 } },
            { id: 'label', content: { kind: 'text', text: '{{label}}', style: 'title', align: 'center' }, box: { x: 20, y: 90, width: 280, height: 90 } },
          ],
        },
      },
    },
    elements: [
      { id: 'heading', content: { kind: 'text', text: 'Three steps of an order', style: 'title', align: 'center' } },
      { id: 'packed', use: 'step', with: { number: '01', label: 'Packed' } },
      { id: 'shipped', use: 'step', with: { number: '02', label: 'Shipped' } },
      { id: 'delivered', use: 'step', with: { number: '03', label: 'Delivered' } },
      { id: 'parcel', tone: 'accent', content: { kind: 'icon', icon: 'lucide:package', shape: 'circle' } },
      { id: 'truck', tone: 'accent', content: { kind: 'icon', icon: 'lucide:truck', shape: 'circle' } },
    ],
    snapshots: [
      {
        id: 'k1',
        title: 'Three steps',
        areas: { template: 'header-main' },
        contents: { header: { ids: ['heading'] }, main: { free: STEPS } },
      },
      {
        id: 'k2',
        title: 'Packed',
        areas: HEADER_RAIL,
        contents: { header: { ids: ['heading'] }, main: { arrange: 'center', ids: ['parcel'], size: 0.6 }, rail: { free: STEPS } },
        variants: { packed: 'active' },
        hint: { moves: ['move', 'build'], text: 'The steps slide down, the first is marked and a parcel appears above them.', keeps: KEEPS },
      },
      {
        id: 'k3',
        title: 'Shipped',
        areas: HEADER_RAIL,
        contents: { header: { ids: ['heading'] }, main: { arrange: 'center', ids: ['truck'], size: 0.6 }, rail: { free: STEPS } },
        variants: { packed: 'done', shipped: 'active' },
        hint: { moves: ['replace'], text: 'A truck takes the place of the parcel and the mark moves to the second step.', keeps: KEEPS },
      },
    ],
    scenes: [{ id: 'steps', title: 'Three steps', beats: [beat('b1', 'k1', 's1'), beat('b2', 'k2', 's2'), beat('b3', 'k3', 's3')] }],
  },
};
