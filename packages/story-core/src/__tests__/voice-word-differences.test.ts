import { describe, expect, it } from 'vitest';
import { alignWords, storyLines, wordDifferences } from '../index';
import { voiceTranscript } from '../fixtures/data-sets/voice';
import { demo } from './acceptance/demo-scripts';
import { spokenLine } from './voice-helpers';

const say = (text: string) => spokenLine(text, 0, 0.5);
const differences = (line: string, said: string): number => wordDifferences([line], say(said));

describe('wordDifferences in the readings of the demo story', () => {
  const story = demo('uc-voice-001');
  const lines = storyLines(story);
  const scenes = story.story.sceneIds.map((sceneId) => {
    const beats = new Set(story.story.scenes[sceneId].beats.map(({ id }) => id));
    return lines.filter(({ beatId }) => beats.has(beatId)).map(({ text }) => text);
  });

  it.each([
    { setId: 'voice-clean-read', cuts: [0, 10.51, 32.35, 42.62, Infinity], expected: [0, 0, 0, 0] },
    { setId: 'voice-pauses', cuts: [0, 14.78, 47.28, 60.35, Infinity], expected: [0, 1, 0, 0] },
  ])('counts $expected in $setId', ({ setId, cuts, expected }) => {
    const { words } = voiceTranscript(setId);
    const counts = scenes.map((scene, index) => wordDifferences(scene, words.filter(({ startSeconds }) => startSeconds >= cuts[index] && startSeconds < cuts[index + 1])));
    expect(counts).toEqual(expected);
  });
});

describe('wordDifferences', () => {
  const LINE = 'Yellow taxis wait outside the station';

  it.each([
    ['replaced', 'Yellow taxis stand outside the station'],
    ['left out', 'Yellow taxis wait the station'],
    ['added', 'Yellow taxis always wait outside the station'],
  ])('counts a word that is %s', (_, said) => {
    expect(differences(LINE, said)).toBe(1);
  });

  it('counts three replaced words in a row, which the alignment takes for misheard ones', () => {
    const said = 'Yellow birds sing loudly the station';
    expect(alignWords([LINE], say(said)).lines[0].words).toHaveLength(6);
    expect(differences(LINE, said)).toBe(3);
  });

  it('takes other ways to write the same words as equal', () => {
    expect(differences("It's 2026 and don't stop", 'it is twenty twenty six and do not stop')).toBe(0);
    expect(differences('40%', 'forty percent')).toBe(0);
  });

  it('compares numbers by their value', () => {
    expect(differences('5', 'six')).toBe(1);
    expect(differences('5', 'five')).toBe(0);
  });

  it('ends a number at a pause and at the end of a line', () => {
    const said = [...spokenLine('twenty', 0, 0.5), ...spokenLine('six', 1, 0.5)];
    expect(wordDifferences(['twenty', 'six'], said)).toBe(0);
    expect(wordDifferences(['26'], said)).toBe(2);
  });

  it('does not count sounds of thinking on either side', () => {
    expect(differences('Um, yellow taxis', 'yellow uh taxis')).toBe(0);
  });

  it('counts all words when the other side has none', () => {
    expect(wordDifferences([], say('Yellow taxis wait'))).toBe(3);
    expect(wordDifferences([LINE], [])).toBe(6);
    expect(wordDifferences([], [])).toBe(0);
    expect(wordDifferences(['—'], [])).toBe(0);
    expect(wordDifferences(['—'], say('—'))).toBe(0);
  });
});
