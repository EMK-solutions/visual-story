import { transcriptSchema, type SpokenWord } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { encodeSamples, readVoiceWav, type VoiceSound } from '@/lib/wav';
import { endWithScript } from '../script-end';
import { noise, quiet, sound, tone, word, type Piece } from './synthetic-sound';

const WORD_SECONDS = 0.3;
const GAP_SECONDS = 0.1;
const KEPT_SECONDS = 0.3;

/** The words of a text, one every 0.4 s, from a time on. */
const said = (text: string, from = 0): SpokenWord[] =>
  text.split(' ').map((part, index) => {
    const start = from + index * (WORD_SECONDS + GAP_SECONDS);
    return word(part, start, start + WORD_SECONDS);
  });
/** Their sound, up to the end of the last word. */
const voiced = (text: string): Piece[] => text.split(' ').flatMap((_, index) => (index === 0 ? [tone(WORD_SECONDS)] : [quiet(GAP_SECONDS), tone(WORD_SECONDS)]));
const lengthOf = (pieces: readonly Piece[]): number => pieces.reduce((sum, piece) => sum + piece.seconds, 0);

const wavOf = (made: VoiceSound): Uint8Array => new Uint8Array(encodeSamples(made.samples));

const LINES = ['We open the shop.', 'Then customers come back.'];
const SCRIPT = 'We open the shop. Then customers come back.';
const LAST = 'Then customers come back.';
const SCRIPT_END = lengthOf(voiced(SCRIPT));

function ended(pieces: Piece[], words: SpokenWord[], lines: readonly string[] = LINES, backgroundDb?: number) {
  const made = sound(pieces, backgroundDb);
  const bytes = wavOf(made);
  return { made, bytes, result: endWithScript(bytes, { words, durationSeconds: made.durationSeconds }, lines) };
}

/** The script, a pause, and what comes after. */
const after = (...rest: Piece[]): Piece[] => [...voiced(SCRIPT), quiet(1), ...rest];

describe('endWithScript', () => {
  it('cuts a repeat that the transcription leaves out, in the pause after the last word', () => {
    const words = said(SCRIPT);
    const { made, result } = ended(after(...voiced(LAST), quiet(0.3)), words);
    expect(result).not.toBeNull();
    const read = readVoiceWav(result!.bytes);
    if (!read.ok) throw new Error(read.reason);
    expect(read.sound.durationSeconds).toBeCloseTo(SCRIPT_END + KEPT_SECONDS, 1);
    expect(result!.transcript).toEqual({ words, durationSeconds: read.sound.durationSeconds });
    expect(read.sound.samples).toEqual(made.samples.slice(0, read.sound.samples.length));
    expect(transcriptSchema.safeParse(result!.transcript).success).toBe(true);
  });

  it('keeps the first of two last sentences when the transcription hears both', () => {
    const words = [...said(SCRIPT), ...said(LAST, SCRIPT_END + 1)];
    const { result } = ended(after(...voiced(LAST), quiet(0.3)), words);
    expect(result?.transcript.words).toEqual(said(SCRIPT));
    expect(result?.transcript.durationSeconds).toBeCloseTo(SCRIPT_END + KEPT_SECONDS, 1);
  });

  it('keeps the first when only the end of the sentence is said again, and when it is said twice more', () => {
    const part = 'come back.';
    const partly = ended(after(...voiced(part)), [...said(SCRIPT), ...said(part, SCRIPT_END + 1)]);
    expect(partly.result?.transcript.words).toEqual(said(SCRIPT));
    const second = SCRIPT_END + 1 + lengthOf(voiced(LAST)) + 1;
    const twice = ended(after(...voiced(LAST), quiet(1), ...voiced(LAST)), [...said(SCRIPT), ...said(LAST, SCRIPT_END + 1), ...said(LAST, second)]);
    expect(twice.result?.transcript.words).toEqual(said(SCRIPT));
  });

  it('drops other words after the script', () => {
    const { result } = ended(after(...voiced('Thank you all')), [...said(SCRIPT), ...said('Thank you all', SCRIPT_END + 1)]);
    expect(result?.transcript.words).toEqual(said(SCRIPT));
  });

  it('keeps the whole of a last word that goes on after the time it was given', () => {
    const words = said(SCRIPT).map((item, index, all) => (index === all.length - 1 ? { ...item, endSeconds: item.endSeconds - 0.1 } : item));
    const { result } = ended(after(...voiced(LAST)), words);
    expect(result?.transcript.durationSeconds).toBeCloseTo(SCRIPT_END + KEPT_SECONDS, 1);
  });

  it('finds the end when the last line is empty or ends in a dash', () => {
    const { result } = ended(after(...voiced(LAST)), said(SCRIPT), ['We open the shop.', 'Then customers come back. —', '']);
    expect(result?.transcript.words).toEqual(said(SCRIPT));
  });

  it('changes nothing in a voice that it has cut', () => {
    const { result } = ended(after(...voiced(LAST)), said(SCRIPT));
    expect(endWithScript(result!.bytes, result!.transcript, LINES)).toBeNull();
  });

  it.each<[string, Piece[]]>([
    ['the voice ends with the script', [...voiced(SCRIPT), quiet(0.4)]],
    ['only silence follows', after(quiet(2))],
    ['a short noise follows', after(tone(0.2), quiet(0.5))],
    ['a long breath follows', after(noise(0.8, -42), quiet(0.5))],
    ['there is no real pause after the last word', [...voiced(SCRIPT), quiet(0.15), ...voiced(LAST)]],
    ['the first pause comes long after the last word', [...voiced(SCRIPT), quiet(0.1), ...voiced(LAST), quiet(1), tone(1)]],
  ])('cuts nothing when %s', (_case, pieces) => {
    expect(ended(pieces, said(SCRIPT)).result).toBeNull();
  });

  it('cuts nothing when silence cannot be told from speech', () => {
    expect(ended(after(...voiced(LAST)), said(SCRIPT), LINES, -24).result).toBeNull();
  });

  it.each<[string, string]>([
    ['the last word', 'We open the shop. Then customers come'],
    ['the last line', 'We open the shop.'],
    ['the last word, but another one', 'We open the shop. Then customers come tomorrow.'],
  ])('cuts nothing when the script has not been heard to its end: without %s', (_case, heard) => {
    const pieces = [...voiced(heard), quiet(1), ...voiced(LAST)];
    expect(ended(pieces, said(heard)).result).toBeNull();
  });

  it('cuts nothing without lines or words', () => {
    expect(ended(after(...voiced(LAST)), said(SCRIPT), []).result).toBeNull();
    expect(ended(after(...voiced(LAST)), said(SCRIPT), ['', '—']).result).toBeNull();
    expect(ended(after(...voiced(LAST)), []).result).toBeNull();
  });

  describe('a script that says its last sentence twice', () => {
    const pieces = after(...voiced(LAST), quiet(0.3));
    const both = [...said(SCRIPT), ...said(LAST, SCRIPT_END + 1)];

    it.each<[string, string[]]>([
      ['in two lines', [...LINES, LAST]],
      ['in one line', ['We open the shop.', `${LAST} ${LAST}`]],
    ])('keeps both, %s', (_case, lines) => {
      expect(ended(pieces, both, lines).result).toBeNull();
      // The transcription leaves the second one out: it is still the author's.
      expect(ended(pieces, said(SCRIPT), lines).result).toBeNull();
    });

    it('loses a third one', () => {
      const third = SCRIPT_END + 1 + lengthOf(voiced(LAST)) + 1;
      const { result } = ended([...after(...voiced(LAST)), quiet(1), ...voiced(LAST)], [...both, ...said(LAST, third)], [...LINES, LAST]);
      expect(result?.transcript.words).toEqual(both);
    });

    it('keeps a pair of sentences that comes twice', () => {
      const lines = ['We open.', 'They come.', 'We open.', 'They come.'];
      const once = 'We open. They come.';
      expect(ended([...voiced(once), quiet(1), ...voiced(once)], said(once), lines).result).toBeNull();
    });
  });

  it.each<[string, string, string]>([
    ['For teams it simply works.', 'It simply works.', 'For it simply works.'],
    ['This year we keep the plan simple.', 'Simple.', 'This year we keep the simple.'],
    ['For small teams it is free.', 'It is free.', 'For small lantern it is free.'],
    ['It today open we works.', 'Works.', 'It works works.'],
    ['For teams it simply just works.', 'It simply works.', 'For it simply works.'],
    ['We open for twenty five minutes.', '25 minutes.', 'We open 25 minutes.'],
  ])('cuts nothing when "%s" holds the last line "%s" and was not heard completely', (earlier, last, heard) => {
    const first = ['The shop opens today.', earlier];
    const words = `The shop opens today. ${heard}`;
    const { result } = ended([...voiced(words), quiet(1), ...voiced(last)], said(words), [...first, last]);
    expect(result).toBeNull();
  });

  it.each<[string, string[], string]>([
    ['two lines', ['We start small.', 'We grow fast.', 'We start small, we grow fast.'], 'We start small. We grow fast.'],
    ['two of three lines', ['What do you get?', 'One team.', 'One plan.', 'One team, one plan.'], 'What do you One team. One plan.'],
  ])('cuts nothing when the last line joins %s before it and is left out by the transcription', (_case, lines, heard) => {
    const last = lines.at(-1)!;
    expect(ended([...voiced(heard), quiet(1), ...voiced(last)], said(heard), lines).result).toBeNull();
    // Heard as well, only what comes after it goes.
    const all = `${heard} ${last}`;
    const { result } = ended([...voiced(all), quiet(1), ...voiced(last)], said(all), lines);
    expect(result?.transcript.words).toEqual(said(all));
  });

  it('cuts a repeat when the earlier line that holds the last one was heard completely', () => {
    const heard = 'For teams it simply works. It simply works.';
    const { result } = ended([...voiced(heard), quiet(1), ...voiced('It simply works.')], said(heard), ['For teams it simply works.', 'It simply works.']);
    expect(result?.transcript.words).toEqual(said(heard));
  });

  it('keeps a phrase that comes three times in the last line when one of them was not heard', () => {
    const phrase = 'yes we can';
    const heard = `${phrase} ${phrase}`;
    const { result } = ended([...voiced(heard), quiet(1), ...voiced(phrase)], said(heard), ['Yes we can, yes we can, yes we can.']);
    expect(result).toBeNull();
  });

  it('cuts nothing from a file that is no voice sound', () => {
    expect(endWithScript(new Uint8Array([1, 2, 3]), { words: said(SCRIPT), durationSeconds: 5 }, LINES)).toBeNull();
  });
});
