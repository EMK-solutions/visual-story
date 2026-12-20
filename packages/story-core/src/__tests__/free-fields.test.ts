import { describe, expect, it } from 'vitest';
import { closestField, unknownFieldFaults } from '../free/fields';
import { expandFreeScene } from '../free/helpers';

type Json = Record<string, unknown>;

const title = { id: 'title', content: { kind: 'text', text: 'The plan', style: 'title', align: 'left' } };
const icon = { id: 'a', content: { kind: 'icon', icon: 'lucide:star', shape: 'circle' } };

/** Two pictures with a header, the second closer; `change` writes the trap into a copy. */
function scene(change: (written: { elements: Json[]; snapshots: Json[]; transitions: Json[] }) => void = () => undefined): Json {
  const written = {
    elements: [{ ...title }, { ...icon }],
    snapshots: [
      { id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } },
      { id: 'p2', title: 'p2', kind: 'key', states: {}, camera: { x: 480, y: 270, width: 960, height: 540 }, areas: { template: 'header-main' }, contents: { main: { ids: ['a'] } } },
    ] as Json[],
    transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, ease: 'settle' }] as Json[],
  };
  change(written);
  return { title: 'Fields', mode: 'free', ...written, beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }] };
}

const faultsOf = (change: Parameters<typeof scene>[0]): string[] => expandFreeScene(scene(change)).faults;

describe('fields a free answer may write (review of P5, traps)', () => {
  it('accepts an answer that writes only known fields', () => {
    expect(unknownFieldFaults(scene())).toEqual([]);
    expect(expandFreeScene(scene()).faults).toEqual([]);
  });

  it('says where a field of spec v3 belongs when it is written on the wrong object', () => {
    expect(faultsOf((s) => Object.assign(s.snapshots[0]!, { show: { header: {} } }))).toEqual(['Snapshot "p1": "show" belongs inside "areas".']);
    expect(faultsOf((s) => Object.assign(s.snapshots[0]!, { diagram: 'flow' }))).toEqual(['Snapshot "p1": "diagram" belongs inside an entry of "contents".']);
    expect(faultsOf((s) => Object.assign(s.snapshots[0]!, { anchor: 'view' }))).toEqual(['Snapshot "p1": "anchor" belongs on an element.']);
    expect(faultsOf((s) => Object.assign(s.snapshots[1]!, { stagger: { groups: ['a'] } }))).toEqual(['Snapshot "p2": "stagger" belongs on a transition.']);
    expect(faultsOf((s) => Object.assign(s.transitions[0]!, { walkthrough: { ids: ['a'] } }))).toEqual(['Transition "t1": "walkthrough" belongs on a snapshot.']);
  });

  it('says an element-level lineHeight belongs inside content', () => {
    expect(faultsOf((s) => Object.assign(s.elements[0]!, { lineHeight: 'tight' }))).toEqual(['Element "title": "lineHeight" belongs inside "content".']);
  });

  it('says a text fit written on an element belongs inside content (TT P3)', () => {
    const name = { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title' } };
    const step = { content: { kind: 'panel', type: 'card', width: 320, height: 240, children: [{ ...name }] } };
    const withStep = (s: { elements: Json[] }, template: Json) => Object.assign(s, { templates: { step: template } });
    expect(faultsOf((s) => Object.assign(s.elements[1]!, { fit: 'same' }))).toEqual(['Element "a": "fit" belongs inside "content".']);
    const panel = { id: 'p', content: { kind: 'panel', type: 'card', width: 320, height: 240, children: [{ id: 'kid', fit: 'none', content: { kind: 'text', text: 'Kid', style: 'title' } }] } };
    expect(unknownFieldFaults(scene((s) => s.elements.push(panel)))).toEqual(['Element "kid": "fit" belongs inside "content".']);
    expect(unknownFieldFaults(scene((s) => withStep(s, { ...step, fit: 'same' })))).toEqual(['Template "step": "fit" belongs inside "content".']);
    expect(unknownFieldFaults(scene((s) => withStep(s, { content: { ...step.content, children: [{ ...name, fit: 'shrink' }] } })))).toEqual(['Template "step", element "name": "fit" belongs inside "content".']);
  });

  it('keeps an element-level fit of the renderer silent', () => {
    expect(faultsOf((s) => Object.assign(s.elements[1]!, { fit: 'scale' }))).toEqual([]);
    expect(faultsOf((s) => Object.assign(s.elements[1]!, { fit: 'reflow' }))).toEqual([]);
  });

  it('names the field a misspelling means', () => {
    expect(faultsOf((s) => Object.assign(s.snapshots[1]!, { dims: { ids: ['a'] } }))).toEqual(['Snapshot "p2": "dims" is not a field of a snapshot; did you mean "dim"?']);
    expect(faultsOf((s) => Object.assign(s.snapshots[1]!, { walkThrough: { ids: ['a'] } }))).toEqual(['Snapshot "p2": "walkThrough" is not a field of a snapshot; did you mean "walkthrough"?']);
    expect(faultsOf((s) => Object.assign(s.snapshots[1]!, { cam: { x: 0, y: 0, width: 960, height: 540 } }))).toEqual(['Snapshot "p2": "cam" is not a field of a snapshot; did you mean "camera"?']);
    expect(faultsOf((s) => Object.assign(s.elements[0]!, { anchored: 'view' }))).toEqual(['Element "title": "anchored" is not a field of an element; did you mean "anchor"?']);
    expect(faultsOf((s) => Object.assign(s.transitions[0]!, { stagger: { group: ['a'] } }))).toEqual(['Transition "t1": stagger: "group" is not a field of a stagger; did you mean "groups"?']);
  });

  it('says only that the field is unknown when nothing is close', () => {
    expect(faultsOf((s) => Object.assign(s.snapshots[0]!, { weather: 'calm' }))).toEqual(['Snapshot "p1": "weather" is not a field of a snapshot.']);
  });

  it('suggests a field it shortens, else one at most two edits away', () => {
    expect(closestField('cam', ['dim', 'camera'])).toBe('camera');
    expect(closestField('light', ['lit', 'pin'])).toBe('lit');
    expect(closestField('zz', ['dim'])).toBeUndefined();
  });
});
