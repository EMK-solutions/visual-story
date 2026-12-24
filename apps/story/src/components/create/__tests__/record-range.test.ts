import { describe, expect, it } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { firstRange, rangeAround, readingSeconds, scenesInRange, scenesToRead, withFrom, withTo } from '../record-range';

const scene = (id: string, speech: string, title = ''): StoryboardScene => ({ id, title, shows: '', speech });
const OFFERED = scenesToRead([scene('a', 'One line.\nAnother line.', 'Why now'), scene('b', ' … '), scene('c', 'Third scene.'), scene('d', 'Fourth scene.')]);
const rows = (...own: string[]) => ['a', 'b', 'c', 'd'].map((sceneId): SceneVoiceRow => ({ sceneId, hasWords: true, isOwn: own.includes(sceneId), kept: null, state: { kind: 'none' }, voiceSeconds: null, estimateSeconds: 1, voiceName: null }));

describe('the scenes to read', () => {
  it('have words, with their number, their title and a line per segment', () => {
    expect(OFFERED.map(({ id, title, lines }) => [id, title, lines])).toEqual([
      ['a', '1 Why now', ['One line.', 'Another line.']],
      ['c', 'Scene 3', ['Third scene.']],
      ['d', 'Scene 4', ['Fourth scene.']],
    ]);
  });

  it('start with the first one that does not use the own voice', () => {
    expect(firstRange(OFFERED, [])).toEqual({ fromId: 'a', toId: 'd' });
    expect(firstRange(OFFERED, rows())).toEqual({ fromId: 'a', toId: 'd' });
    expect(firstRange(OFFERED, rows('a', 'd'))).toEqual({ fromId: 'c', toId: 'd' });
    expect(firstRange(OFFERED, rows('a', 'c', 'd'))).toEqual({ fromId: 'a', toId: 'd' });
    expect(firstRange([], rows())).toBeNull();
  });
});

describe('a range', () => {
  it('has the scenes from one to the other, and their time', () => {
    const inside = scenesInRange(OFFERED, { fromId: 'a', toId: 'c' });
    expect(inside.map(({ id }) => id)).toEqual(['a', 'c']);
    expect(readingSeconds(inside)).toBeCloseTo(OFFERED[0].seconds + OFFERED[1].seconds);
    expect(scenesInRange(OFFERED, null)).toEqual([]);
  });

  it('has the scenes between both ends when a scene was moved past the other', () => {
    const [a, c, d] = OFFERED;
    expect(scenesInRange([a, d, c], { fromId: 'c', toId: 'd' }).map(({ id }) => id)).toEqual(['d', 'c']);
  });

  it('has the end that is left when the scene of the other is gone', () => {
    expect(scenesInRange(OFFERED, { fromId: 'c', toId: 'gone' }).map(({ id }) => id)).toEqual(['c']);
    expect(scenesInRange(OFFERED, { fromId: 'gone', toId: 'gone' })).toEqual([]);
  });

  it('never ends before it starts', () => {
    const range = { fromId: 'c', toId: 'c' };
    expect(withFrom(OFFERED, range, 'a')).toEqual({ fromId: 'a', toId: 'c' });
    expect(withFrom(OFFERED, range, 'd')).toEqual({ fromId: 'd', toId: 'd' });
    expect(withTo(OFFERED, range, 'd')).toEqual({ fromId: 'c', toId: 'd' });
    expect(withTo(OFFERED, range, 'a')).toEqual({ fromId: 'a', toId: 'a' });
  });

  it('stands around the scenes of a recording that are still there', () => {
    expect(rangeAround(OFFERED, ['c', 'gone', 'd'])).toEqual({ fromId: 'c', toId: 'd' });
    expect(rangeAround(OFFERED, ['b'])).toBeNull();
  });
});
