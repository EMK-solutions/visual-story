import { describe, expect, it } from 'vitest';
import { stateAt, stopTime, storylineOutline } from '../../index';
import { demo } from './demo-scripts';
import { moments } from './maps-helpers';
import { arrivalsIn, blockOfLine, expectNoChange, lineEnd, lineStart, saidIn, voiced } from './voice-helpers';

const said = saidIn('voice-still-picture');
const voice = voiced(said, demo('uc-voice-006'));
const { project } = voice;

/** Card id → the first and the last speech segment of its step. */
const STEPS = [['checkout', 2, 4], ['partners', 5, 7], ['support', 8, 9]] as const;
const CARDS = STEPS.map(([id]) => id);
const arrivals = arrivalsIn(project, CARDS, 0, lineEnd(said, 9));

describe('UC-VOICE-006: a picture grows in steps, with rests in between, voice-still-picture', () => {
  it.each(STEPS)('AC-VOICE-006-1 %s arrives during segment %i, the first of its step', (id, first) => {
    expect(arrivals[id]!.starts).toBeGreaterThanOrEqual(lineStart(said, first) - 0.3);
    expect(arrivals[id]!.starts).toBeLessThan(lineEnd(said, first));
    expect(arrivals[id]!.visible).toBeLessThan(lineStart(said, first + 1));
  });

  it.each(STEPS)('AC-VOICE-006-2 changes nothing while %s is explained', (_id, first, last) => {
    expectNoChange(project, lineStart(said, first + 1), lineEnd(said, last));
  });

  it.each(STEPS)('AC-VOICE-006-3 %s stays in its place when the next one arrives', (id) => {
    const boxAt = (seconds: number) => {
      const { x, y, width, height } = stateAt(project, seconds).elements.find(({ elementId }) => elementId === id)!;
      return [x, y, width, height];
    };
    const { visible } = arrivals[id]!;
    const place = boxAt(visible);
    for (const seconds of moments(visible, lineEnd(said, 9))) boxAt(seconds).forEach((side, index) => expect(Math.abs(side - place[index]!), `${id} at ${seconds} s`).toBeLessThan(0.01));
  });

  it('AC-VOICE-006-4 stops once, when the whole picture is there', () => {
    const stops = storylineOutline(project).scenes[0]!.beats.filter(({ isStop }) => isStop);
    expect(stops.map(({ beatId }) => beatId)).toEqual([blockOfLine(voice, 8).beatId]);
    const { elements } = stateAt(project, stopTime(stops[0]!));
    for (const id of CARDS) expect(elements.find(({ elementId }) => elementId === id)?.opacity).toBe(1);
    expect(stopTime(stops[0]!)).toBeGreaterThanOrEqual(lineEnd(said, 9));
  });
});
