import { describe, expect, it } from 'vitest';
import { assignRecordings, storyLines, wordsOfPart } from '../index';
import type { RecordedWords, SceneLines, SpokenWord, Transcript, VoiceAssignment } from '../index';
import { voiceTranscript } from '../fixtures/data-sets/voice';
import { demo } from './acceptance/demo-scripts';

/** All parts of a proposal: those of the scenes, then the unused ones. */
const allParts = ({ scenes, unused }: VoiceAssignment) => [...scenes.flatMap(({ parts }) => parts), ...unused];

/** Proposes, and checks that every word is in one part at most, and in just one when its recording is used. */
function assign(scenes: readonly SceneLines[], recordings: readonly RecordedWords[]): VoiceAssignment {
  const assignment = assignRecordings(scenes, recordings);
  const parts = allParts(assignment);
  for (const { recordingId, transcript } of recordings) {
    const own = parts.filter((part) => part.recordingId === recordingId);
    if (own.length === 0) continue;
    const words = own.flatMap((part) => wordsOfPart(transcript, part)).sort((a, b) => a.startSeconds - b.startSeconds);
    expect(words).toEqual(transcript.words);
  }
  for (const { text, recordingId, fromSeconds, toSeconds } of assignment.unused) {
    const { transcript } = recordings.find((recording) => recording.recordingId === recordingId)!;
    expect(text).toBe(wordsOfPart(transcript, { recordingId, fromSeconds, toSeconds }).map((word) => word.text).join(' '));
  }
  return assignment;
}

describe('the readings of the demo story', () => {
  const story = demo('uc-voice-001');
  const lines = storyLines(story);
  const scenes = story.story.sceneIds.map((sceneId): SceneLines => {
    const beats = new Set(story.story.scenes[sceneId].beats.map(({ id }) => id));
    return { sceneId, lines: lines.filter(({ beatId, text }) => beats.has(beatId) && text.trim() !== '').map(({ text }) => text) };
  });

  it.each([
    { setId: 'voice-clean-read', cuts: [10.51, 32.35, 42.62] },
    { setId: 'voice-pauses', cuts: [14.78, 47.28, 60.35] },
  ])('cuts $setId into its four scenes', ({ setId, cuts }) => {
    const transcript = voiceTranscript(setId);
    const { scenes: voiced, unused } = assign(scenes, [{ recordingId: 'r1', transcript }]);
    expect(unused).toEqual([]);
    expect(voiced.map(({ sceneId }) => sceneId)).toEqual(scenes.map(({ sceneId }) => sceneId));
    const edges = [0, ...cuts, transcript.durationSeconds];
    voiced.forEach(({ parts }, index) => {
      expect(parts).toEqual([{ recordingId: 'r1', fromSeconds: expect.closeTo(edges[index], 9), toSeconds: expect.closeTo(edges[index + 1], 9) }]);
    });
    // Neighbours share the very same cut.
    voiced.slice(1).forEach(({ parts }, index) => expect(parts[0].fromSeconds).toBe(voiced[index].parts[0].toSeconds));
  });

  it('gives a recording of two scenes to these two, from its start to its end', () => {
    const [from, to] = [10.51, 42.62];
    const words = voiceTranscript('voice-clean-read')
      .words.filter(({ startSeconds, endSeconds }) => startSeconds > from && endSeconds < to)
      .map((word) => ({ ...word, startSeconds: word.startSeconds - from, endSeconds: word.endSeconds - from }));
    const { scenes: voiced, unused } = assign(scenes, [{ recordingId: 'r1', transcript: { words, durationSeconds: to - from } }]);
    expect(unused).toEqual([]);
    expect(voiced.map(({ sceneId }) => sceneId)).toEqual([scenes[1].sceneId, scenes[2].sceneId]);
    expect(voiced[0].parts[0].fromSeconds).toBe(0);
    expect(voiced[1].parts[0].toSeconds).toBe(to - from);
  });
});

const [RED, BLUE, GREEN, YELLOW] = ['Red apples grow here', 'Blue boats sail away', 'Green birds sing loudly', 'Yellow taxis wait outside'];
const FOUR: SceneLines[] = [RED, BLUE, GREEN, YELLOW].map((line, index) => ({ sceneId: `s${index + 1}`, lines: [line] }));

const WORD_SECONDS = 0.5;

/** Texts one after the other, half a second per word; a number is a pause. Without one, half a second is silent between two texts. */
function recording(recordingId: string, ...said: (string | number)[]): RecordedWords {
  const words: SpokenWord[] = [];
  let seconds = 0;
  said.forEach((item, index) => {
    if (typeof item === 'number') {
      seconds += item;
      return;
    }
    if (typeof said[index - 1] === 'string') seconds += 0.5;
    for (const text of item.split(' ')) {
      words.push({ text, startSeconds: seconds, endSeconds: seconds + WORD_SECONDS });
      seconds += WORD_SECONDS;
    }
  });
  const transcript: Transcript = { words, durationSeconds: seconds + 0.5 };
  return { recordingId, transcript };
}

/** What each scene says, by its id. */
function saidByScene(assignment: VoiceAssignment, recordings: readonly RecordedWords[]): Record<string, string[]> {
  const textOf = (part: VoiceAssignment['scenes'][number]['parts'][number]): string =>
    wordsOfPart(recordings.find(({ recordingId }) => recordingId === part.recordingId)!.transcript, part).map(({ text }) => text).join(' ');
  return Object.fromEntries(assignment.scenes.map(({ sceneId, parts }) => [sceneId, parts.map(textOf)]));
}

function propose(scenes: readonly SceneLines[], ...recordings: RecordedWords[]) {
  const assignment = assign(scenes, recordings);
  return { ...assignment, said: saidByScene(assignment, recordings), unusedTexts: assignment.unused.map(({ recordingId, text }) => [recordingId, text]) };
}

describe('words beside the scenes', () => {
  it('leaves out other words where a scene is skipped at the start', () => {
    const { said, unusedTexts } = propose(FOUR, recording('r1', 'Okay then', BLUE, GREEN));
    expect(said).toEqual({ s2: [BLUE], s3: [GREEN] });
    expect(unusedTexts).toEqual([['r1', 'Okay then']]);
  });

  it('keeps a sound of thinking at the start', () => {
    const { scenes, said, unused } = propose(FOUR, recording('r1', 'Um', BLUE, GREEN));
    expect(said).toEqual({ s2: [`Um ${BLUE}`], s3: [GREEN] });
    expect(scenes[0].parts[0].fromSeconds).toBe(0);
    expect(unused).toEqual([]);
  });

  it('leaves out other words where a scene is skipped at the end', () => {
    const { said, unusedTexts } = propose(FOUR, recording('r1', RED, BLUE, 'That was all'));
    expect(said).toEqual({ s1: [RED], s2: [BLUE] });
    expect(unusedTexts).toEqual([['r1', 'That was all']]);
  });

  it('keeps other words at both ends when no scene is skipped there', () => {
    const { said, unused } = propose(FOUR, recording('r1', 'Okay then', RED, BLUE, GREEN, YELLOW, 'That was all'));
    expect(said).toEqual({ s1: [`Okay then ${RED}`], s2: [BLUE], s3: [GREEN], s4: [`${YELLOW} That was all`] });
    expect(unused).toEqual([]);
  });

  it('leaves out a scene said in quite other words', () => {
    const { said, unusedTexts } = propose(FOUR, recording('r1', RED, 'Ships leave the harbour', GREEN, YELLOW));
    expect(said).toEqual({ s1: [RED], s3: [GREEN], s4: [YELLOW] });
    expect(unusedTexts).toEqual([['r1', 'Ships leave the harbour']]);
  });

  it('gives an added sentence to the scene it is nearer to', () => {
    const { said, unused } = propose(FOUR, recording('r1', RED, 0.2, 'They taste nice', 1, BLUE, GREEN, YELLOW));
    expect(said).toEqual({ s1: [`${RED} They taste nice`], s2: [BLUE], s3: [GREEN], s4: [YELLOW] });
    expect(unused).toEqual([]);
  });

  it('cuts in the first of equal pauses', () => {
    expect(propose(FOUR, recording('r1', RED, 'They taste nice', BLUE, GREEN, YELLOW)).said.s2).toEqual([`They taste nice ${BLUE}`]);
  });
});

describe('several recordings', () => {
  it('may come in any order', () => {
    const { scenes, said, unused } = propose(FOUR, recording('r1', GREEN, YELLOW), recording('r2', RED, BLUE));
    expect(said).toEqual({ s1: [RED], s2: [BLUE], s3: [GREEN], s4: [YELLOW] });
    expect(scenes.map(({ parts }) => parts[0].recordingId)).toEqual(['r2', 'r2', 'r1', 'r1']);
    expect(unused).toEqual([]);
  });

  it('takes the later of two equal takes', () => {
    const { scenes, unusedTexts } = propose(FOUR, recording('r1', RED), recording('r2', RED));
    expect(scenes.map(({ parts }) => parts.map(({ recordingId }) => recordingId))).toEqual([['r2']]);
    expect(unusedTexts).toEqual([['r1', RED]]);
  });

  it('keeps the first take when the later one has only half the words', () => {
    const { scenes, unusedTexts } = propose(FOUR, recording('r1', RED), recording('r2', 'Red apples'));
    expect(scenes.map(({ parts }) => parts.map(({ recordingId }) => recordingId))).toEqual([['r1']]);
    expect(unusedTexts).toEqual([['r2', 'Red apples']]);
  });

  it('puts a scene together from its lines', () => {
    const scenes = [{ sceneId: 's1', lines: [RED, BLUE] }];
    expect(propose(scenes, recording('r1', RED), recording('r2', BLUE)).said).toEqual({ s1: [RED, BLUE] });
  });

  it('puts a scene together in the order of its lines, whatever the order of the recordings', () => {
    const scenes = [{ sceneId: 's1', lines: [RED, BLUE, GREEN] }];
    expect(propose(scenes, recording('r1', BLUE), recording('r2', RED)).said).toEqual({ s1: [RED, BLUE] });
    const { said, unused } = propose(scenes, recording('r1', GREEN), recording('r2', RED), recording('r3', BLUE));
    expect(said).toEqual({ s1: [RED, BLUE, GREEN] });
    expect(unused).toEqual([]);
  });

  it('lists what is unused in the order of the recordings and their times', () => {
    const { unusedTexts } = propose(FOUR, recording('r1', RED, 'Ships leave the harbour', GREEN), recording('r2', 'Nothing of this fits'), recording('r3', RED));
    expect(unusedTexts).toEqual([['r1', RED], ['r1', 'Ships leave the harbour'], ['r2', 'Nothing of this fits']]);
  });
});

describe('words that stand in several scenes', () => {
  const scenesOf = (...lines: string[]): SceneLines[] => lines.map((line, index) => ({ sceneId: `s${index + 1}`, lines: [line] }));
  const withOwn = (scenes: readonly SceneLines[], ...own: string[]): SceneLines[] => scenes.map((scene) => ({ ...scene, hasOwnVoice: own.includes(scene.sceneId) }));
  const TWICE = scenesOf(RED, BLUE, RED, GREEN);

  it('go to the first of them', () => {
    expect(propose(TWICE, recording('r1', RED)).said).toEqual({ s1: [RED] });
    expect(propose(scenesOf(RED, RED, RED), recording('r1', RED, RED)).said).toEqual({ s1: [RED], s2: [RED] });
  });

  it('go to a scene without an own voice before that', () => {
    expect(propose(withOwn(TWICE, 's1'), recording('r1', RED)).said).toEqual({ s3: [RED] });
    expect(propose(withOwn(TWICE, 's1', 's3'), recording('r1', RED)).said).toEqual({ s1: [RED] });
  });

  it('stay beside the scene that was read with them', () => {
    expect(propose(withOwn(TWICE, 's3'), recording('r1', RED, GREEN)).said).toEqual({ s3: [RED], s4: [GREEN] });
    expect(propose(TWICE, recording('r1', BLUE, RED)).said).toEqual({ s2: [BLUE], s3: [RED] });
  });

  it('move together when several scenes stand there twice, also over one without words', () => {
    const scenes = [...scenesOf(RED, '', BLUE, GREEN), ...scenesOf(RED, BLUE).map(({ lines }, index) => ({ sceneId: `t${index + 1}`, lines }))];
    expect(propose(scenes, recording('r1', RED, BLUE)).said).toEqual({ s1: [RED], s3: [BLUE] });
  });

  it('stay where more of the scene is said', () => {
    expect(propose(scenesOf(`${RED} every single year`, BLUE, RED), recording('r1', RED)).said).toEqual({ s3: [RED] });
  });

  it('go to the same words in other lines, with the lines they have there', () => {
    const scenes: SceneLines[] = [{ sceneId: 's1', lines: [RED, BLUE] }, { sceneId: 's2', lines: [`${RED}. ${BLUE.toUpperCase()}!`] }];
    expect(propose(scenes, recording('r1', RED, BLUE)).said).toEqual({ s1: [`${RED} ${BLUE}`] });
    // The second reading has other lines of the scene than the first one.
    expect(propose(scenes, recording('r1', RED), recording('r2', BLUE)).said).toEqual({ s1: [RED, BLUE] });
  });
});

describe('the same words read several times', () => {
  const scene = (sceneId: string, ...lines: string[]): SceneLines => ({ sceneId, lines });
  const THRICE = [scene('s1', RED), scene('s2', BLUE), scene('s3', RED), scene('s4', GREEN), scene('s5', RED)];

  it('go to the first scenes that have them, one after the other', () => {
    expect(propose(THRICE, recording('r1', RED, RED)).said).toEqual({ s1: [RED], s3: [RED] });
  });

  it('never go to one scene twice, also when the first reading moves on', () => {
    // The matching takes s1 and s5, where the words stand in one line.
    const scenes = THRICE.map((one) => (one.sceneId === 's3' ? scene('s3', 'Red apples', 'grow here') : one));
    const own = [{ ...scenes[0], hasOwnVoice: true }, ...scenes.slice(1)];
    expect(propose(own, recording('r1', RED, RED)).said).toEqual({ s3: [RED], s5: [RED] });
  });

  it('go to one scene each when every reading is a file of its own', () => {
    const { scenes, unused } = propose(THRICE.slice(0, 4), recording('r1', RED), recording('r2', RED));
    expect(scenes.map(({ sceneId, parts }) => [sceneId, parts.map(({ recordingId }) => recordingId)])).toEqual([['s1', ['r1']], ['s3', ['r2']]]);
    expect(unused).toEqual([]);
  });

  it('replace the first take when every scene that has them got one', () => {
    const { scenes, unusedTexts } = propose(THRICE.slice(0, 4), recording('r1', RED), recording('r2', RED), recording('r3', RED));
    expect(scenes.map(({ sceneId, parts }) => [sceneId, parts.map(({ recordingId }) => recordingId)])).toEqual([['s1', ['r3']], ['s3', ['r2']]]);
    expect(unusedTexts).toEqual([['r1', RED]]);
  });

  it('stay with a scene that was read only in part', () => {
    const { said, unusedTexts } = propose(THRICE.slice(0, 4), recording('r1', 'Red apples'), recording('r2', RED));
    expect(said).toEqual({ s1: [RED] });
    expect(unusedTexts).toEqual([['r1', 'Red apples']]);
  });
});

describe('scenes with similar words', () => {
  const scenesOf = (...lines: string[]): SceneLines[] => lines.map((line, index) => ({ sceneId: `s${index + 1}`, lines: [line] }));
  const COUNTRIES = [
    'First, the market in Germany. Sales reached 40 million euros, up 8 percent.',
    'Second, the market in France. Sales reached 25 million euros, up 12 percent.',
    'Third, the market in Spain. Sales reached 10 million euros, up 3 percent.',
    'So we invest in France next year.',
  ];
  const [BERLIN, MUNICH] = ['Our team in Berlin grew this year', 'Our team in Munich grew this year'];

  it('get the recording that was read for them, one file each', () => {
    const { said, unused } = propose(scenesOf(...COUNTRIES), ...COUNTRIES.map((text, index) => recording(`r${index + 1}`, text)));
    expect(said).toEqual(Object.fromEntries(COUNTRIES.map((text, index) => [`s${index + 1}`, [text]])));
    expect(unused).toEqual([]);
  });

  it('do not get what was read for the other one', () => {
    expect(propose(scenesOf(BERLIN, MUNICH), recording('r1', MUNICH)).said).toEqual({ s2: [MUNICH] });
    expect(propose(scenesOf(MUNICH, BERLIN), recording('r1', MUNICH)).said).toEqual({ s1: [MUNICH] });
  });

  it.each([
    'Our team in um Munich grew this year',
    'Our team um in Munich grew this year',
    'Our team in Munich um grew this year',
    'Our team in the Munich grew this um year',
  ])('get a file whole when a word is added in it: %s', (text) => {
    expect(propose(scenesOf(BERLIN, MUNICH), recording('r1', text)).said).toEqual({ s2: [text] });
    const berlin = text.replace('Munich', 'Berlin');
    expect(propose(scenesOf(BERLIN, MUNICH), recording('r1', berlin)).said).toEqual({ s1: [berlin] });
  });

  it('get a new reading also when only the other one has no own voice', () => {
    const [berlin, munich] = scenesOf(BERLIN, MUNICH);
    expect(propose([{ ...berlin, hasOwnVoice: true }, munich], recording('r1', BERLIN)).said).toEqual({ s1: [BERLIN] });
    expect(propose([berlin, { ...munich, hasOwnVoice: true }], recording('r1', MUNICH)).said).toEqual({ s2: [MUNICH] });
  });
});

describe('recordings and scenes without a match', () => {
  it('leaves out a recording that fits nowhere, whole', () => {
    const other = recording('r1', 'Nothing of this fits');
    expect(propose(FOUR, other).scenes).toEqual([]);
    expect(assign(FOUR, [other]).unused).toEqual([{ recordingId: 'r1', fromSeconds: 0, toSeconds: other.transcript.durationSeconds, text: 'Nothing of this fits' }]);
    expect(assign([], [other]).unused).toHaveLength(1);
  });

  it('has nothing to say about a recording without words', () => {
    expect(assign(FOUR, [recording('r1'), recording('r2', 'Um')])).toEqual({ scenes: [], unused: [] });
    expect(assign([], [])).toEqual({ scenes: [], unused: [] });
  });

  it('does not take a scene without words for a skipped one', () => {
    const silent = (sceneId: string): SceneLines => ({ sceneId, lines: [] });
    const scenes = [silent('a'), FOUR[0], silent('b'), FOUR[1], silent('c')];
    const { said, unused } = propose(scenes, recording('r1', 'Okay then', RED, 0.2, 'They taste nice', 1, BLUE, 'That was all'));
    expect(said).toEqual({ s1: [`Okay then ${RED} They taste nice`], s2: [`${BLUE} That was all`] });
    expect(unused).toEqual([]);
  });

  it('does not voice a scene by a small word that it shares', () => {
    const scenes = [
      { sceneId: 's1', lines: ['The red apples grow here'] },
      { sceneId: 's2', lines: ['The blue boats sail away'] },
    ];
    expect(propose(scenes, recording('r1', 'The blue boats sail away')).said).toEqual({ s2: ['The blue boats sail away'] });
  });
});
