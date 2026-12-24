import { voiceTranscript, type RecordingPart, type Transcript } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import {
  draftReport,
  draftScenes,
  EMPTY_DRAFT,
  isUsed,
  recordingSentences,
  scenesToAdd,
  sentenceText,
  withoutRecordings,
  withStart,
  withText,
  withTick,
  withTitle,
  type DraftScene,
  type DraftSentence,
  type SceneDraft,
} from '../scene-draft';
import { EMPTY_VOICE, sceneVoiceChangesSchema, sceneVoiceState, withSceneChanges, type VoiceView } from '../story-voice';
import type { StoryboardScene } from '../storyboard-doc';
import { sceneStats } from '../storyboard-scenes';

/** Half a second per word. */
const heard = (text: string): Transcript => {
  const words = text.split(' ').map((word, index) => ({ text: word, startSeconds: index / 2, endSeconds: index / 2 + 0.4 }));
  return { words, durationSeconds: words.length / 2 };
};
const TAXIS = heard('Taxis wait outside. Rain falls hard. Nobody walks home. Lights go on.');
const PLUMS = heard('Plums are blue. Pears are green. Apples are red.');
const R1 = recordingSentences('r1', TAXIS);
const R2 = recordingSentences('r2', PLUMS);
const ALL = [...R1, ...R2];

const ids = (scenes: readonly DraftScene[]): string[][] => scenes.map(({ sentences }) => sentences.map(({ id }) => id));
const idsOf = (sentences: readonly DraftSentence[]): string[] => sentences.map(({ id }) => id);
const part = (recordingId: string, fromSeconds: number, toSeconds: number): RecordingPart => ({ recordingId, fromSeconds, toSeconds });
/** The same numbers on every run. */
function randoms(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return state / 2 ** 31;
  };
}

describe('recordingSentences', () => {
  it('names each sentence by its words and keeps its stretch', () => {
    expect(R2.map(({ id, heard: text, before, isStart }) => [id, text, before, isStart])).toEqual([
      ['r2:0-2', 'Plums are blue.', '\n', true],
      ['r2:3-5', 'Pears are green.', '\n', false],
      ['r2:6-8', 'Apples are red.', '\n', false],
    ]);
    expect(R2[0].part?.toSeconds).toBe(R2[1].part?.fromSeconds);
  });
});

describe('draftScenes', () => {
  it('starts with one scene for each recording', () => {
    const scenes = draftScenes(ALL, EMPTY_DRAFT);
    expect(ids(scenes)).toEqual([idsOf(R1), idsOf(R2)]);
    expect(scenes.map(({ parts, title, seconds }) => ({ parts, title, seconds }))).toEqual([
      { parts: [part('r1', 0, 6)], title: '', seconds: 6 },
      { parts: [part('r2', 0, 4.5)], title: '', seconds: 4.5 },
    ]);
    expect(scenes[1].speech).toBe('Plums are blue.\nPears are green.\nApples are red.');
    expect(sceneVoiceChangesSchema.safeParse(scenesToAdd(scenes, new Set()).changes).success).toBe(true);
    expect(draftScenes([], EMPTY_DRAFT)).toEqual([]);
  });

  it('divides a recording: its scenes meet at one time', () => {
    const [first, second] = draftScenes(ALL, withStart(EMPTY_DRAFT, R1[2].id, true));
    expect(ids([first, second])).toEqual([idsOf(R1.slice(0, 2)), idsOf(R1.slice(2))]);
    expect(first.parts[0].toSeconds).toBe(second.parts[0].fromSeconds);
  });

  it('joins a recording with the scene before', () => {
    const scenes = draftScenes(ALL, withStart(EMPTY_DRAFT, R2[0].id, false));
    expect(ids(scenes)).toEqual([idsOf(ALL)]);
    expect(scenes[0].parts).toEqual([part('r1', 0, 6), part('r2', 0, 4.5)]);
    expect(scenes[0].seconds).toBe(10.5);
  });

  it('is as before after a start and a join at one place', () => {
    const draft = withStart(withStart(EMPTY_DRAFT, R1[2].id, true), R1[2].id, false);
    expect(draftScenes(ALL, draft)).toEqual(draftScenes(ALL, EMPTY_DRAFT));
  });

  it('ignores a sentence that is not there, and never joins the first one', () => {
    const draft = withStart(withStart(EMPTY_DRAFT, 'r9:0-3', true), R1[0].id, false);
    expect(draftScenes(ALL, draft)).toEqual(draftScenes(ALL, EMPTY_DRAFT));
  });

  it('has every sentence once, in order, whatever is started and joined', () => {
    const next = randoms(7);
    let draft = EMPTY_DRAFT;
    for (let step = 0; step < 200; step += 1) {
      draft = withStart(draft, ALL[Math.floor(next() * ALL.length)].id, next() < 0.5);
      expect(ids(draftScenes(ALL, draft)).flat()).toEqual(idsOf(ALL));
    }
  });

  it('keeps changes with their sentences when recordings move, come and go', () => {
    const draft = withText(withTitle(withStart(EMPTY_DRAFT, R1[2].id, true), R1[2].id, 'Home'), R2[1], 'Pears are yellow.');
    const shown = (sentences: readonly DraftSentence[]) => draftScenes(sentences, draft).map(({ id, title, speech }) => ({ id, title, speech }));
    const [first, home, plums] = shown(ALL);
    expect(home).toMatchObject({ id: R1[2].id, title: 'Home' });
    expect(plums.speech).toContain('Pears are yellow.');
    expect(shown([...R2, ...R1])).toEqual([plums, first, home]);
    const later = recordingSentences('r3', PLUMS);
    expect(shown([...ALL, ...later])).toEqual([first, home, plums, { id: later[0].id, title: '', speech: 'Plums are blue.\nPears are green.\nApples are red.' }]);
    expect(shown(R2)).toEqual([plums]);
  });
});

describe('titles and corrected words', () => {
  it('a title comes back with the start of its scene', () => {
    const id = R1[2].id;
    const started = withTitle(withStart(EMPTY_DRAFT, id, true), id, 'Home');
    const joined = withStart(started, id, false);
    expect(draftScenes(R1, joined).map(({ title }) => title)).toEqual(['']);
    expect(draftScenes(R1, withStart(joined, id, true)).map(({ title }) => title)).toEqual(['', 'Home']);
  });

  it('a title is one line of at most 200 characters', () => {
    const titleOf = (title: string): string => draftScenes(R1, withTitle(EMPTY_DRAFT, R1[0].id, title))[0].title;
    expect(titleOf('x'.repeat(201))).toBe('x'.repeat(200));
    expect(titleOf('Why\r\n now')).toBe('Why now');
    expect(titleOf('Why ')).toBe('Why ');
    expect(withTitle(withTitle(EMPTY_DRAFT, R1[0].id, 'Why'), R1[0].id, '')).toEqual(EMPTY_DRAFT);
    const spaced = draftScenes(R1, withTitle(EMPTY_DRAFT, R1[0].id, ' Why  now '));
    expect(scenesToAdd(spaced, new Set()).scenes[0].title).toBe('Why now');
  });

  it('a corrected text is in the words of the scene until it is taken away', () => {
    const draft = withText(EMPTY_DRAFT, R2[1], ' Pears are\nyellow. ');
    expect(sentenceText(R2[1], draft)).toBe('Pears are yellow.');
    expect(draftScenes(R2, draft)[0].speech).toBe('Plums are blue.\nPears are yellow.\nApples are red.');
    expect(withText(draft, R2[1], ' ')).toEqual(EMPTY_DRAFT);
    expect(withText(draft, R2[1], 'Pears  are green.')).toEqual(EMPTY_DRAFT);
  });

  it.each(['# new', '> new', '> # new'])('never makes a scene line: %s', (text) => {
    expect(sentenceText(R1[0], withText(EMPTY_DRAFT, R1[0], text))).toBe('new');
  });
});

describe('the recordings of a draft', () => {
  it('uses one that no scene has, unless the author says otherwise', () => {
    expect([isUsed(EMPTY_DRAFT, 'r1', false), isUsed(EMPTY_DRAFT, 'r1', true)]).toEqual([true, false]);
    expect(isUsed(withTick(EMPTY_DRAFT, 'r1', false), 'r1', false)).toBe(false);
    expect(isUsed(withTick(EMPTY_DRAFT, 'r1', true), 'r1', true)).toBe(true);
    expect(isUsed(EMPTY_DRAFT, 'constructor', true)).toBe(false);
  });

  it('keeps the changes of the others when scenes were made', () => {
    const change = (draft: SceneDraft, id: string, sentence: DraftSentence): SceneDraft =>
      withText(withTitle(withStart(withTick(draft, id, true), sentence.id, true), sentence.id, 'Title'), sentence, 'Other words.');
    const [other] = recordingSentences('r10', TAXIS);
    const kept = change(EMPTY_DRAFT, 'r10', other);
    expect(withoutRecordings(change(kept, 'r1', R1[1]), ['r1', 'r2'])).toEqual(kept);
  });
});

describe('scenesToAdd', () => {
  it('gives each scene a free id, its words and its voice', () => {
    const made = ['scene-1', 'scene-2', 'scene-3', 'scene-4'];
    const newId = (taken: ReadonlySet<string>): string => made.find((id) => !taken.has(id)) ?? '';
    const taken = new Set(['scene-2']);
    const drafted = draftScenes(ALL, withTitle(EMPTY_DRAFT, R1[0].id, 'Taxis'));
    expect(scenesToAdd(drafted, taken, newId)).toEqual({
      scenes: [
        { id: 'scene-1', title: 'Taxis', shows: '', speech: drafted[0].speech },
        { id: 'scene-3', title: '', shows: '', speech: drafted[1].speech },
      ],
      changes: { 'scene-1': { own: [part('r1', 0, 6)], use: 'own' }, 'scene-3': { own: [part('r2', 0, 4.5)], use: 'own' } },
    });
    expect([...taken]).toEqual(['scene-2']);
  });

  it.each(['voice-clean-read', 'voice-pauses'])('makes scenes whose voice fits: %s', (setId) => {
    const transcript = voiceTranscript(setId);
    const sentences = recordingSentences('r1', transcript);
    const stateOf = (draft: SceneDraft) => {
      const { scenes, changes } = scenesToAdd(draftScenes(sentences, draft), new Set());
      const recording = { id: 'r1', source: 'microphone' as const, name: 'Take', durationSeconds: transcript.durationSeconds };
      const voice = withSceneChanges({ ...EMPTY_VOICE, recordings: [recording], recordingsMade: 1 }, changes);
      const view: VoiceView = { voice, transcripts: { r1: transcript } };
      return scenes.map((scene) => sceneVoiceState(view, scene.id, sceneStats(scene).segments));
    };
    const divided = sentences.reduce((draft, { id }, index) => (index % 3 === 0 ? withStart(draft, id, true) : draft), EMPTY_DRAFT);
    const states = stateOf(divided);
    expect(states.length).toBeGreaterThan(2);
    expect(states.every(({ kind }) => kind === 'fits')).toBe(true);
    const [first, ...others] = stateOf(withText(divided, sentences[1], `${sentences[1].heard} Indeed.`));
    expect(first).toEqual({ kind: 'differs', words: 1 });
    expect(others.every(({ kind }) => kind === 'fits')).toBe(true);
  });
});

describe('draftReport', () => {
  const scene = (over: Partial<DraftScene> = {}): DraftScene => ({ id: 'r1:0-1', title: '', sentences: [], speech: 'One line.', parts: [part('r1', 0, 1)], seconds: 1, ...over });
  const lines = (count: number): string => Array.from({ length: count }, () => 'One line.').join('\n');
  const scenes = (count: number, over?: Partial<DraftScene>): DraftScene[] => Array.from({ length: count }, () => scene(over));
  const existing = (count: number, speech = ''): StoryboardScene[] => Array.from({ length: count }, (_, index) => ({ id: `scene-${index}`, title: '', shows: '', speech }));
  const runs = (count: number): string => `In Create, these scenes take at least ${count} runs.`;
  const nothing = { faults: [], hints: [] };

  it('says nothing without scenes or below the limits', () => {
    expect(draftReport([], existing(41))).toEqual(nothing);
    expect(draftReport(scenes(12), [])).toEqual(nothing);
  });

  it('counts the scenes of the story', () => {
    expect(draftReport(scenes(4), existing(36)).faults).toEqual([]);
    expect(draftReport(scenes(8), existing(36)).faults).toEqual(['That makes 44 scenes with the 36 you have. A storyboard holds at most 40, so join some.']);
    expect(draftReport(scenes(41), []).faults).toEqual(['That makes 41 scenes. A storyboard holds at most 40, so join some.']);
  });

  it('names a scene with too many characters or recordings', () => {
    const ofParts = (count: number): Partial<DraftScene> => ({ parts: Array.from({ length: count }, (_, index) => part(`r${index + 1}`, 0, 1)) });
    expect(draftReport([scene({ speech: 'x'.repeat(20000) }), scene(ofParts(50))], [])).toEqual(nothing);
    expect(draftReport([scene({ speech: 'x'.repeat(20001) }), scene(ofParts(51))], []).faults).toEqual([
      'Scene 1 has more than 20,000 characters. Start another scene in it.',
      'Scene 2 goes through more than 50 recordings. Start another scene in it.',
    ]);
  });

  it('hints at a scene and a story that are too long for key frames', () => {
    const tooLong = 'Scene 1 has 81 sentences. Key frames can be made for at most 80 at a time, so start another scene in it.';
    expect(draftReport([scene({ speech: lines(80) })], [])).toEqual(nothing);
    expect(draftReport([scene({ speech: lines(81) })], [])).toEqual({ faults: [], hints: [tooLong] });
    expect(draftReport([scene({ speech: lines(80) })], existing(2, lines(60))).hints).toEqual([]);
    expect(draftReport([scene({ speech: lines(81) })], existing(2, lines(60))).hints).toEqual([
      tooLong,
      'The story would have 201 sentences. Key frames can be made for at most 200.',
    ]);
  });

  it('counts the runs of the new scenes', () => {
    expect(draftReport(scenes(2, { speech: lines(40) }), []).hints).toEqual([]);
    expect(draftReport(scenes(13), []).hints).toEqual([runs(2)]);
    expect(draftReport(scenes(3, { speech: lines(50) }), []).hints).toEqual([runs(3)]);
  });
});
