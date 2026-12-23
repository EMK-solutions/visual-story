import { describe, expect, it } from 'vitest';
import { assembleKeyFrames } from '../key-frames/assemble';
import { MIN_LAYOUT_CHANGE_SECONDS, withLayoutPace } from '../staging/pace';

type Json = Record<string, unknown>;

const BESIDE = { kind: 'beside', side: 'left' };
const snapshots: Json[] = [{ id: 'a' }, { id: 'b', staging: BESIDE }, { id: 'c', staging: { ...BESIDE, share: 60 } }, { id: 'd', staging: { kind: 'speaker' } }];

const move = (fromSnapshotId: string, toSnapshotId: string, durationSeconds: number, more: Json = {}): Json => ({ id: 't', fromSnapshotId, toSnapshotId, durationSeconds, ...more });
const paced = (transition: Json): Json | undefined => withLayoutPace([transition], snapshots)[0];

describe('withLayoutPace', () => {
  it('gives a short change of layout its least time, and a curve when it had none', () => {
    expect(MIN_LAYOUT_CHANGE_SECONDS).toBe(0.8);
    expect(paced(move('a', 'b', 0.3, { ease: 'linear' }))).toEqual(move('a', 'b', 0.8, { ease: 'settle' }));
    expect(paced(move('a', 'b', 0.5, { ease: 'arrive' }))).toEqual(move('a', 'b', 0.8, { ease: 'arrive' }));
    expect(paced(move('b', 'd', 0.5))).toEqual(move('b', 'd', 0.8));
  });

  it('keeps a cut and a move that is long enough', () => {
    for (const seconds of [0, 0.8, 1.2]) {
      const written = move('a', 'b', seconds, { ease: 'linear' });
      expect(paced(written)).toBe(written);
    }
  });

  it('keeps a move inside one layout, also when only one end writes the default share', () => {
    const written = move('b', 'c', 0.3, { ease: 'linear' });
    expect(paced(written)).toBe(written);
  });

  it('judges each leg of a "via" on its own', () => {
    const first = move('a', 'c', 0.3, { ease: 'linear', via: [{ snapshotId: 'b', durationSeconds: 0.4 }] });
    expect(paced(first)).toEqual({ ...first, via: [{ snapshotId: 'b', durationSeconds: 0.8 }] });
    const last = move('b', 'a', 0.3, { ease: 'linear', via: [{ snapshotId: 'c', durationSeconds: 0.4 }] });
    expect(paced(last)).toEqual({ ...last, durationSeconds: 0.8, ease: 'settle' });
  });

  it('leaves what is malformed to the validation', () => {
    const written: Json[] = [move('a', 'nowhere', 0.3), { id: 't', via: 'b' }, move('a', 'b', Number.NaN), move('a', 'a', 0.3, { via: [null, 'b'] })];
    expect(withLayoutPace(written, [...snapshots, { id: 'x', staging: 'beside' }])).toEqual(written);
  });

  it('turns the hint "cut" into a short move when the layout changes, and only then', () => {
    const icon = { id: 'shop', content: { kind: 'icon', icon: 'lucide:store', shape: 'circle' } };
    const states = { shop: { x: 200, y: 200, width: 600, height: 600, opacity: 1 } };
    const hint = { moves: ['cut'], text: 'At once.', keeps: [] };
    const answer = {
      keyVisuals: [{ id: 'shop', name: 'Shop', role: 'The shop.', elementId: 'shop' }],
      elements: [icon],
      snapshots: [{ id: 'p1', title: 'One', states }, { id: 'p2', title: 'Two', states, staging: BESIDE, hint }, { id: 'p3', title: 'Three', states, staging: BESIDE, hint }],
      scenes: [{ id: 'main', title: 'Main', beats: ['p1', 'p2', 'p3'].map((snapshotId, index) => ({ id: `b${index}`, snapshotId, speechSegmentId: `s${index + 1}` })) }],
    };
    const { project } = assembleKeyFrames(answer, ['One.', 'Two.', 'Three.'].map((text, index) => ({ id: `s${index + 1}`, text })), 'cut');
    expect(project?.story.snapshots.map(({ staging }) => staging)).toEqual([undefined, BESIDE, BESIDE]);
    expect(project?.story.transitions.map(({ durationSeconds, ease }) => [durationSeconds, ease])).toEqual([[0.8, 'settle'], [0.3, 'linear']]);
  });
});
