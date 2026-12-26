import { splitSegments, type Transcript } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import {
  draftScenes,
  EMPTY_DRAFT,
  recordingSentences,
  scenesToAdd,
  scriptSentences,
  sentenceText,
  withProposal,
  withStart,
  withText,
  withTick,
  withTitle,
  type DraftSentence,
  type SceneDraft,
} from '../scene-draft';
import type { ProposedScene } from '../scene-proposal';
import { sceneStats, storyboardPlan } from '../storyboard-scenes';

/** Half a second per word. */
const heard = (text: string): Transcript => {
  const words = text.split(' ').map((word, index) => ({ text: word, startSeconds: index / 2, endSeconds: index / 2 + 0.4 }));
  return { words, durationSeconds: words.length / 2 };
};
const R1 = recordingSentences('r1', heard('Taxis wait outside. Rain falls hard. Nobody walks home. Lights go on.'));
const R2 = recordingSentences('r2', heard('Plums are blue. Pears are green. Apples are red.'));
const ALL = [...R1, ...R2];
const SCRIPT = 'Taxis wait outside. Rain falls hard.\n\n  Nobody walks home.\nLights go on.\n\nPlums are blue.';

const shown = (sentences: readonly DraftSentence[], draft: SceneDraft) => draftScenes(sentences, draft).map(({ id, title }) => [id, title]);

/** The same numbers on every run. */
function randoms(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return state / 2 ** 31;
  };
}

describe('withProposal', () => {
  it('has exactly the proposed scenes, also where a recording starts', () => {
    const scenes = [{ title: 'Night', first: 1 }, { title: 'Home and fruit', first: 3 }];
    expect(shown(ALL, withProposal(EMPTY_DRAFT, ALL, scenes))).toEqual([[R1[0].id, 'Night'], [R1[2].id, 'Home and fruit']]);
  });

  it('replaces earlier starts and titles and keeps corrected words and ticks', () => {
    const ticked = withText(withTick(EMPTY_DRAFT, 'r1', true), R1[1], 'Rain falls softly.');
    const byHand = withTitle(withTitle(withStart(ticked, R1[1].id, true), R1[1].id, 'Rain'), R1[0].id, 'Taxis');
    const draft = withProposal(byHand, ALL, [{ title: 'All', first: 1 }, { title: 'Fruit', first: 5 }]);
    expect(shown(ALL, draft)).toEqual([[R1[0].id, 'All'], [R2[0].id, 'Fruit']]);
    expect(shown(ALL, withStart(draft, R1[1].id, true))[1]).toEqual([R1[1].id, '']);
    expect([draft.texts, draft.ticks]).toEqual([byHand.texts, byHand.ticks]);
  });

  it('leaves sentences alone that were not asked about', () => {
    const byHand = withTitle(withStart(EMPTY_DRAFT, R2[1].id, true), R2[1].id, 'Pears');
    const draft = withProposal(byHand, R1, [{ title: 'Night', first: 1 }]);
    expect(shown(ALL, draft)).toEqual([[R1[0].id, 'Night'], [R2[0].id, ''], [R2[1].id, 'Pears']]);
    expect(shown(R2, draft)).toEqual(shown(R2, byHand));
  });

  it('never changes a word, whatever is proposed', () => {
    const next = randoms(11);
    for (const sentences of [ALL, scriptSentences(SCRIPT)]) {
      const corrected = withText(EMPTY_DRAFT, sentences[1], 'Other words.');
      const words = sentences.map((sentence) => sentenceText(sentence, corrected)).join(' ').split(/\s+/);
      for (let round = 0; round < 100; round += 1) {
        const scenes = sentences.flatMap((_, index): ProposedScene[] => (index === 0 || next() < 0.4 ? [{ title: `T${index}`, first: index + 1 }] : []));
        const drafted = draftScenes(sentences, withProposal(corrected, sentences, scenes));
        expect(drafted.map(({ title }) => title)).toEqual(scenes.map(({ title }) => title));
        expect(drafted.flatMap(({ speech }) => speech.split(/\s+/))).toEqual(words);
      }
    }
  });
});

describe('scriptSentences', () => {
  it('cuts a script and keeps the white space between its sentences', () => {
    expect(scriptSentences(SCRIPT).map(({ id, heard: text, before, part, isStart }) => [id, text, before, part, isStart])).toEqual([
      ['s1', 'Taxis wait outside.', '', null, true],
      ['s2', 'Rain falls hard.', ' ', null, false],
      ['s3', 'Nobody walks home.', '\n\n  ', null, false],
      ['s4', 'Lights go on.', '\n', null, false],
      ['s5', 'Plums are blue.', '\n\n', null, false],
    ]);
    expect(scriptSentences(' \n ')).toEqual([]);
  });

  it.each([
    ['paragraphs', SCRIPT],
    ['one line', 'Taxis wait. Rain falls.'],
    ['tabs and spaces', '\tTaxis\twait.  Rain   falls.\n\t\nLights go on.'],
    ['white space around it', '\n\n  Taxis wait. Rain falls.'],
  ])('all white space and words together are the script: %s', (_case, script) => {
    const sentences = scriptSentences(script);
    expect(sentences.map(({ before, heard: text }) => before + text).join('')).toBe(script);
    expect(draftScenes(sentences, EMPTY_DRAFT).map(({ speech }) => speech)).toEqual([script.trim()]);
  });

  it('reads the line ends of Windows as line breaks', () => {
    expect(scriptSentences(SCRIPT.replaceAll('\n', '\r\n'))).toEqual(scriptSentences(SCRIPT));
  });

  it('a scene that starts at a paragraph has no blank lines around it', () => {
    const sentences = scriptSentences(SCRIPT);
    const drafted = draftScenes(sentences, withStart(withStart(EMPTY_DRAFT, 's3', true), 's5', true));
    expect(drafted.map(({ speech }) => speech)).toEqual(['Taxis wait outside. Rain falls hard.', 'Nobody walks home.\nLights go on.', 'Plums are blue.']);
  });

  it('no scene can start with a piece that would be read as a scene line', () => {
    const script = 'The whole team waited for the long report about many small things every single month, # five more days each time.';
    expect(splitSegments(script).some(({ text }) => text.startsWith('#'))).toBe(true);
    expect(scriptSentences(script).map(({ before, heard: text }) => before + text).join('')).toBe(script);
    expect(scriptSentences(script).some(({ heard: text }) => text.startsWith('#'))).toBe(false);
  });

  it.each([
    ['\u00a0# Five more days. Rain falls.', 'Five more days. Rain falls.'],
    ['\ufeff> 5 days\nRain falls.', '5 days\nRain falls.'],
    ['\u00a0# > # Taxis  wait.', 'Taxis  wait.'],
    ['\u00a0>\nRain falls.', 'Rain falls.'],
    ['Rain falls.\n\u00a0# Taxis wait.', 'Rain falls.\n\u00a0# Taxis wait.'],
  ])('keeps every word and gives no scene line for %j', (script, speech) => {
    const sentences = scriptSentences(script);
    expect(draftScenes(sentences, EMPTY_DRAFT).map((scene) => scene.speech)).toEqual([speech]);
    const { scenes } = scenesToAdd(draftScenes(sentences, EMPTY_DRAFT), new Set());
    expect(storyboardPlan(scenes).problems).toEqual([]);
  });

  it('a sentence that is left as it was, is not corrected', () => {
    const [sentence] = scriptSentences('Taxis\twait  outside.');
    expect(withText(EMPTY_DRAFT, sentence, sentence.heard)).toEqual(EMPTY_DRAFT);
  });
});

describe('scenes without a recording', () => {
  it('have the estimated length, no parts and no voice', () => {
    const drafted = draftScenes(scriptSentences(SCRIPT), withStart(EMPTY_DRAFT, 's3', true));
    const { scenes, changes } = scenesToAdd(drafted, new Set());
    expect(changes).toEqual({});
    expect(drafted.map(({ parts }) => parts)).toEqual([[], []]);
    expect(drafted.map(({ seconds }) => seconds)).toEqual(scenes.map((scene) => sceneStats(scene).seconds));
    expect(drafted[0].seconds).toBeGreaterThan(0);
  });

  it('only scenes with parts get a voice', () => {
    const drafted = [...draftScenes(scriptSentences(SCRIPT), EMPTY_DRAFT), ...draftScenes(R1, EMPTY_DRAFT)];
    const { scenes, changes } = scenesToAdd(drafted, new Set());
    expect(changes).toEqual({ [scenes[1].id]: { own: drafted[1].parts, use: 'own' } });
  });
});
