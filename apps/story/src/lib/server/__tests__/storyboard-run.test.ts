import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, stagingOf, THEME_PRESETS, VERTICAL_FRAME, type Staging } from '@visual-flow/story-core';
import { generationInputSchema } from '@/lib/generation-input';
import { storyboardPlan } from '@/lib/storyboard-scenes';
import { STORYBOARD_MODES as DOC_MODES, newStoryboard, newVersionSchema, type StoryboardDoc, type StoryboardScene } from '@/lib/storyboard-doc';
import { KEY_FRAMES_REQUEST_LEAD } from '../key-frames-guide';
import { DEFAULT_GUIDE_SETTINGS } from '../mixed-guide';
import { NOTHING_TO_DRAW, STORYBOARD_MODES, checkStoryboardAnswer, newVersionOf, runFromDoc, storyboardPrompt, type StoryboardRun } from '../storyboard-run';

const { parcel } = KEY_FRAMES_FIXTURES;
const NOW = new Date('2026-12-19T10:00:00.000Z');
const texts = parcel.segments.map((segment) => segment.text);

/** The parcel words as two scenes of a storyboard. */
const PARCEL_SCENES: StoryboardScene[] = [
  { id: 'scene-aaaa1111', title: 'In the warehouse', shows: 'Where an order starts.', speech: `${texts[0]} ${texts[1]}` },
  { id: 'scene-bbbb2222', title: 'On the road', shows: 'The parcel travels.', speech: `${texts[2]} ${texts[3]}` },
];

const docWith = (scenes: StoryboardScene[], settings: Partial<StoryboardDoc['settings']> = {}): StoryboardDoc => {
  const doc = newStoryboard('parcel-1a2b3c', 'Parcel', NOW);
  return { ...doc, scenes, settings: { ...doc.settings, ...settings } };
};

const runOf = (doc: StoryboardDoc, mode: 'key-frames' | 'animated' = 'key-frames'): StoryboardRun => {
  const made = runFromDoc(doc, mode);
  if (!made.ok) throw new Error(made.error);
  return made.run;
};

/** The good story of the v3-agent route's test. */
const GOOD_V3 = JSON.stringify({
  title: 'Seats',
  elements: [{ id: 'note', content: { kind: 'text', text: 'Twenty seats', style: 'title', align: 'center' } }],
  snapshots: [{ id: 'p1', title: 'Seats', kind: 'key', areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: ['note'] } } }],
  transitions: [],
  scenes: [{ id: 'seats', title: 'Seats', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
});

const inlineRun = (patch: Partial<StoryboardRun> = {}): StoryboardRun => ({
  mode: 'key-frames',
  segments: texts,
  scenes: parcel.scenes,
  guide: DEFAULT_GUIDE_SETTINGS,
  font: 'inter',
  theme: null,
  ...patch,
});

describe('runFromDoc', () => {
  it('takes the segments and scenes of the plan, the guide, the font and the model of the document', () => {
    const doc = docWith(PARCEL_SCENES, { style: { presetId: 'data-story' }, pace: { presetId: 'lively' }, themeId: 'daylight', font: 'lora', model: { provider: 'openai', model: 'gpt-6.2-sol' } });
    const run = runOf(doc);
    expect(run.mode).toBe('key-frames');
    expect(run.segments).toEqual(texts);
    expect(run.scenes.map(({ title, first, last }) => ({ title, first, last }))).toEqual([
      { title: 'In the warehouse', first: 1, last: 2 },
      { title: 'On the road', first: 3, last: 4 },
    ]);
    expect(run.guide).toMatchObject({ style: 'data-story', pace: 'lively', theme: 'daylight', colours: 'default' });
    expect(run.theme).toBe('daylight');
    expect(run.font).toBe('lora');
    expect(run.model).toEqual({ provider: 'openai', model: 'gpt-6.2-sol' });
  });

  it('leaves the theme to the model when the document says so, and has no model without one', () => {
    const run = runOf(docWith(PARCEL_SCENES, { themeId: 'model' }), 'animated');
    expect(run.theme).toBeNull();
    expect(run.guide.theme).toBeUndefined();
    expect(run.model).toBeUndefined();
    expect(run.mode).toBe('animated');
  });

  const errorOf = (doc: StoryboardDoc): string => {
    const made = runFromDoc(doc, 'key-frames');
    if (made.ok) throw new Error('made a run');
    return made.error;
  };
  const TOO_LONG = 'The storyboard is too long for one run: at most 80 speech segments of up to 600 characters, and 12 scenes.';
  const scene = (index: number, speech: string): StoryboardScene => ({ id: `scene-${String(index).padStart(4, '0')}`, title: `Scene ${index}`, shows: '', speech });

  it('says what keeps a document from a run', () => {
    expect(errorOf(docWith([]))).toBe('The storyboard has no words yet.');
    const hashLine = [scene(1, 'Words.\n# x')];
    expect(storyboardPlan(hashLine).problems.length).toBeGreaterThan(0);
    expect(errorOf(docWith(hashLine))).toBe(storyboardPlan(hashLine).problems[0]);
    const many = Array.from({ length: 81 }, (_, index) => `Sentence number ${index + 1}.`).join(' ');
    expect(errorOf(docWith([scene(1, many)]))).toBe(TOO_LONG);
    expect(errorOf(docWith(Array.from({ length: 13 }, (_, index) => scene(index + 1, `Words of scene ${index + 1}.`))))).toBe(TOO_LONG);
    expect(errorOf(docWith([scene(1, `${'a'.repeat(600)}b.`)]))).toBe(TOO_LONG);
    expect(errorOf(docWith(PARCEL_SCENES, { model: { provider: 'acme', model: 'x' } }))).toBe('The model of this storyboard is not known.');
  });
});

describe('storyboardPrompt', () => {
  it('reads the storyboard guide for key frames and the v3 guide for an animated draft', async () => {
    const keyFrames = await storyboardPrompt(inlineRun());
    expect(keyFrames.system.startsWith('# Drawing a storyboard')).toBe(true);
    expect(keyFrames.user.startsWith(KEY_FRAMES_REQUEST_LEAD)).toBe(true);
    const animated = await storyboardPrompt(inlineRun({ mode: 'animated' }));
    expect(animated.system.startsWith('# Writing an animated story')).toBe(true);
    expect(animated.user.startsWith('Write the story for this script.')).toBe(true);
    expect(animated.version).not.toBe(keyFrames.version);
  });

  it.each(['key-frames', 'animated'] as const)('has the seconds of the voice in the request only (%s)', async (mode) => {
    const plain = await storyboardPrompt(inlineRun({ mode }));
    const voiced = await storyboardPrompt(inlineRun({ mode, seconds: [3.4, null, null, null] }));
    expect([voiced.system, voiced.version]).toEqual([plain.system, plain.version]);
    expect(voiced.user).toContain(`s1 (3.4 s) ${texts[0]}`);
    expect(voiced.user).toContain('s2 (about ');
    expect(voiced.user).toBe(plain.user.replace(/^s1 \(about [\d.]+ s\)/m, 's1 (3.4 s)'));
  });
});

describe('checkStoryboardAnswer', () => {
  it('draws the storyboard in the theme and gives its sheet', () => {
    const { value, faults } = checkStoryboardAnswer(inlineRun({ theme: 'daylight' }), JSON.stringify(parcel.answer));
    expect(faults).toEqual([]);
    expect(value?.project.theme?.background).toBe('#f8fafc');
    expect(value?.project.theme?.palette).toEqual(THEME_PRESETS.daylight.palette);
    expect(value?.sheet?.rows).toHaveLength(4);
  });

  it('checks an animated draft as a v3 story, without a sheet', () => {
    const { value, faults } = checkStoryboardAnswer(inlineRun({ mode: 'animated', segments: ['The room has twenty seats.'], scenes: [] }), GOOD_V3);
    expect(faults).toEqual([]);
    expect(value?.project).toBeDefined();
    expect(value?.sheet).toBeNull();
  });

  it('builds nothing from an answer that is not JSON', () => {
    expect(checkStoryboardAnswer(inlineRun(), 'no')).toEqual({ value: null, faults: ['The answer is not valid JSON.'] });
  });
});


describe('checkStoryboardAnswer: the colours of a drawing are judged on the theme the story is drawn in', () => {
  const withWord = (fill: string): string => {
    const drawing = { id: 'house', content: { kind: 'drawing', width: 400, height: 300, parts: [{ tag: 'text', attrs: { x: 20, y: 150, fontSize: 90, fill }, text: 'Home' }] } };
    const elements = (parcel.answer.elements as Array<{ id: string }>).map((element) => (element.id === 'house' ? drawing : element));
    return JSON.stringify({ ...parcel.answer, elements });
  };
  const contrast = (faults: string[]) => faults.filter((fault) => fault.includes('hardly show'));

  it('lets dark words stand on the Daylight stage and faults light ones', () => {
    expect(contrast(checkStoryboardAnswer(inlineRun({ theme: 'daylight' }), withWord('#0f172a')).faults)).toEqual([]);
    expect(contrast(checkStoryboardAnswer(inlineRun({ theme: 'daylight' }), withWord('#f8fafc')).faults)).toHaveLength(1);
  });

  it('faults dark words on the Midnight stage', () => {
    expect(contrast(checkStoryboardAnswer(inlineRun({ theme: 'midnight' }), withWord('#0f172a')).faults)).toHaveLength(1);
  });
});

describe('newVersionOf', () => {
  const attempts = [
    { seconds: 3, answerChars: 10, faults: ['one', 'two'] },
    { seconds: 4, answerChars: 20, faults: ['three'] },
    { seconds: 5, answerChars: 2, faults: ['four', 'five', 'six'] },
  ];
  const prompt = { system: 'S', user: 'U', version: 'abc123' };

  it.each([
    ['key-frames', 'storyboard', 'key-frames', 'mixed/v3/key-frames.md', inlineRun({ mode: 'key-frames' }), JSON.stringify(parcel.answer)],
    ['animated', 'animated', 'v3', 'mixed/v3/core.md', inlineRun({ mode: 'animated', segments: ['The room has twenty seats.'], scenes: [] }), GOOD_V3],
  ] as const)('keeps a %s run as a version of mode %s', (_mode, versionMode, format, core, run, answer) => {
    const checked = checkStoryboardAnswer(run, answer);
    const project = checked.value?.project ?? null;
    expect(project).not.toBeNull();
    if (project === null) return;
    const built = { value: { project, sheet: null, answerText: '{"the":"answer"}' }, round: 2, answer: 'the last text' };
    const version = newVersionOf({ run, prompt, built, attempts, provider: 'openai', model: 'gpt-6.2-sol', isAgent: false, costUsd: 0.2, seconds: 30, at: NOW.toISOString() });
    expect(newVersionSchema.safeParse(version).success).toBe(true);
    expect(generationInputSchema.safeParse(version.input).success).toBe(true);
    expect(version.mode).toBe(versionMode);
    expect(version.input.format).toBe(format);
    expect(version.input.guide?.core).toBe(core);
    expect(version.input.guide?.version).toBe('abc123');
    expect(version.input.run).toMatchObject({ attempts: 3, faults: 1, costUsd: 0.2, seconds: 30, at: NOW.toISOString() });
    expect(version.input.run?.answers?.map(({ faults }) => faults)).toEqual(attempts.map(({ faults }) => faults));
    expect(version.input.model).toEqual({ provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' });
    expect(version.answer).toBe('{"the":"answer"}');
    expect(version.project).not.toBeNull();
    expect(version.project).toBe(project);
    expect(version.prompt).toEqual({ guideVersion: 'abc123', system: 'S', user: 'U' });
  });
});

describe('the scenes of a version', () => {
  const keep = (run: StoryboardRun, answer: string) => {
    const { value } = checkStoryboardAnswer(run, answer);
    if (value === null) throw new Error('the answer did not build');
    return newVersionOf({ run, prompt: { system: 'S', user: 'U', version: 'g' }, built: { value, round: 1, answer }, attempts: [{ seconds: 1, answerChars: 1, faults: [] }], provider: 'openai', model: 'gpt-6.2-sol', isAgent: false, costUsd: 0.1, seconds: 3, at: NOW.toISOString() });
  };
  const seats = docWith([{ id: 'scene-cccc3333', title: '', shows: ' A room.\n\n Seats. ', speech: 'The room has twenty seats.' }]);

  it('are those of the document, for a storyboard', () => {
    const version = keep(runOf(docWith(PARCEL_SCENES)), JSON.stringify(parcel.answer));
    expect(version.scenes).toEqual([
      { sceneId: 'scene-aaaa1111', title: 'In the warehouse', shows: 'Where an order starts.', first: 1, last: 2, answerSceneId: 'warehouse' },
      { sceneId: 'scene-bbbb2222', title: 'On the road', shows: 'The parcel travels.', first: 3, last: 4, answerSceneId: 'delivery' },
    ]);
    expect(newVersionSchema.safeParse(version).success).toBe(true);
  });

  it('are those of the document, for an animated draft, a blank title named by its place', () => {
    const version = keep(runOf(seats, 'animated'), GOOD_V3);
    expect(version.scenes).toEqual([{ sceneId: 'scene-cccc3333', title: 'Scene 1', shows: 'A room.\nSeats.', first: 1, last: 1, answerSceneId: 'seats' }]);
  });

  it('are left out for a run given inline, and when they do not fit: the version is kept all the same', () => {
    expect('scenes' in keep(inlineRun(), JSON.stringify(parcel.answer))).toBe(false);
    const long = JSON.parse(GOOD_V3) as { scenes: { id: string }[] };
    const answer = JSON.stringify({ ...long, scenes: long.scenes.map((scene) => ({ ...scene, id: 'x'.repeat(121) })) });
    const version = keep(runOf(seats, 'animated'), answer);
    expect('scenes' in version).toBe(false);
    expect(newVersionSchema.safeParse(version).success).toBe(true);
  });
});

describe('the layouts of a run', () => {
  const LEFT: Staging = { kind: 'beside', side: 'left' };
  const CONTENT: Staging = { kind: 'content' };
  const [WAREHOUSE, ROAD] = PARCEL_SCENES as [StoryboardScene, StoryboardScene];
  /** The speaker on the left, but for the second scene. */
  const staged = (shape: '16:9' | '9:16' = '16:9'): StoryboardDoc => docWith([WAREHOUSE, { ...ROAD, staging: CONTENT }], { format: { shape, staging: LEFT } });
  const PARCEL_TEXT = JSON.stringify(parcel.answer);
  /** As a model may write it, though it is told not to. */
  const WITH_STAGING = JSON.stringify({ ...parcel.answer, snapshots: (parcel.answer.snapshots as object[]).map((snapshot) => ({ ...snapshot, staging: { kind: 'speaker' } })) });
  const keep = (run: StoryboardRun, answer: string) => {
    const { value, faults } = checkStoryboardAnswer(run, answer);
    if (value === null) throw new Error(faults.join(' '));
    return newVersionOf({ run, prompt: { system: 'S', user: 'U', version: 'g' }, built: { value, round: 1, answer }, attempts: [{ seconds: 1, answerChars: 1, faults: [] }], provider: 'openai', model: 'gpt-6.2-sol', isAgent: false, costUsd: 0.1, seconds: 3, at: NOW.toISOString() });
  };

  it("are the scenes' own, else the usual one", () => {
    expect(runOf(staged()).layout).toEqual({ shape: '16:9', scenes: [{ first: 1, last: 2, staging: LEFT }, { first: 3, last: 4, staging: CONTENT }] });
    const second = runFromDoc(staged(), 'animated', [ROAD.id]);
    expect(second.ok && 'layout' in second.run).toBe(false);
  });

  it('are fitted to another shape', () => {
    expect(runOf(staged('9:16')).layout).toEqual({ shape: '9:16', scenes: [{ first: 1, last: 2, staging: { kind: 'stacked', speaker: 'bottom' } }, { first: 3, last: 4, staging: CONTENT }] });
  });

  it('are left out for a plain story, and nothing is said of them', async () => {
    const run = runOf(docWith(PARCEL_SCENES));
    expect('layout' in run).toBe(false);
    expect((await storyboardPrompt(run)).user).not.toContain('## Layouts');
  });

  it.each(['key-frames', 'animated'] as const)('stand at the end of the request of a %s run, and the guide is written for them', async (mode) => {
    const plain = await storyboardPrompt(runOf(docWith(PARCEL_SCENES), mode));
    const { system, user, version } = await storyboardPrompt(runOf(staged(), mode));
    expect(system).toContain('- The output of this story is **16:9, 1920 × 1080 units**. **Each picture has its own size**');
    expect(plain.system).toContain('- The frame is **16:9, 1920 × 1080 units**.');
    expect(version).not.toBe(plain.version);
    expect(user.startsWith(`${plain.user}\n\n## Layouts\n\n`)).toBe(true);
    expect(user).toContain('- Scene 1, segments 1 to 2: the speaker is on the left. Your picture is 1152 × 1080');
  });

  it('are written onto the answer, whatever the model wrote', () => {
    const wide = checkStoryboardAnswer(runOf(staged()), WITH_STAGING).value?.project;
    expect(wide?.story.snapshots.map((snapshot) => stagingOf(snapshot).kind)).toEqual(['beside', 'beside', 'content', 'content']);
    const tall = checkStoryboardAnswer(runOf(staged('9:16')), PARCEL_TEXT).value?.project;
    expect(tall?.frame).toEqual(VERTICAL_FRAME);
    expect(tall?.story.snapshots.map((snapshot) => stagingOf(snapshot).kind)).toEqual(['stacked', 'stacked', 'content', 'content']);
  });

  it("are kept in the record of the version, and the model's text as it wrote it", () => {
    const run = runOf(staged('9:16'));
    const version = keep(run, PARCEL_TEXT);
    expect(version.input.layout).toEqual(run.layout);
    expect(version.answer).toBe(PARCEL_TEXT);
    expect(newVersionSchema.parse(version).input.layout).toEqual(run.layout);
    expect('layout' in keep(runOf(docWith(PARCEL_SCENES)), PARCEL_TEXT).input).toBe(false);
  });

  it('leave the description of a scene that the speaker fills out of the request; the version keeps it with the scene', async () => {
    const shows = 'A photo of me in the hall.';
    for (const staging of [{ kind: 'speaker' }, CONTENT] as const) {
      const run = runOf(docWith([WAREHOUSE, { ...ROAD, shows, staging }]));
      const isDrawn = staging.kind === 'content';
      expect((await storyboardPrompt(run)).user.includes(shows)).toBe(isDrawn);
      const { input, scenes } = keep(run, PARCEL_TEXT);
      expect(JSON.stringify(input.guide).includes(shows)).toBe(isDrawn);
      expect(scenes?.[1]?.shows).toBe(shows);
    }
  });

  it('refuse a run with nothing to draw, also of ticked scenes only', () => {
    const speaker: Staging = { kind: 'speaker' };
    const refused = { ok: false, error: NOTHING_TO_DRAW };
    const second = docWith([WAREHOUSE, { ...ROAD, staging: speaker }]);
    expect(runFromDoc(docWith(PARCEL_SCENES.map((scene) => ({ ...scene, staging: speaker }))), 'key-frames')).toEqual(refused);
    expect(runFromDoc(second, 'key-frames', [ROAD.id])).toEqual(refused);
    expect(runFromDoc(second, 'animated')).toMatchObject({ ok: true });
  });
});

describe('STORYBOARD_MODES', () => {
  it('is the one of the storyboard document', () => {
    expect(STORYBOARD_MODES).toBe(DOC_MODES);
  });
});

describe('contrast warnings of a drawing', () => {
  const withWord = (fill: string): string => {
    const drawing = { id: 'house', content: { kind: 'drawing', width: 400, height: 300, parts: [{ tag: 'text', attrs: { x: 20, y: 150, fontSize: 90, fill }, text: '91%' }] } };
    const elements = (parcel.answer.elements as Array<{ id: string }>).map((element) => (element.id === 'house' ? drawing : element));
    return JSON.stringify({ ...parcel.answer, elements });
  };
  const keep = (answer: string, theme: 'midnight' | 'daylight' = 'midnight') => {
    const run = inlineRun({ theme });
    const checked = checkStoryboardAnswer(run, answer);
    const project = checked.value?.project;
    if (!project) throw new Error('no project');
    const built = { value: { project, sheet: null, answerText: '{}' }, round: 1, answer };
    const version = newVersionOf({ run, prompt: { system: 'S', user: 'U', version: 'abc123' }, built, attempts: [{ seconds: 1, answerChars: 1, faults: [] }], provider: 'openai', model: 'gpt-6.2-sol', isAgent: false, costUsd: 0.1, seconds: 3, at: NOW.toISOString() });
    return { checked, version };
  };

  it('keeps a word in a meaning tone that shows little as a warning of the version, and not as a fault for the model', () => {
    const { checked, version } = keep(withWord('tone:negative'));
    expect(checked.faults.filter((fault) => fault.includes('91%'))).toEqual([]);
    expect(version.input.run?.warnings).toEqual([expect.stringMatching(/^house: the words "91%" in tone:negative show at contrast \d\.\d\d on the stage$/)]);
    expect(generationInputSchema.safeParse(version.input).success).toBe(true);
  });

  it('keeps a warning on a light stage too: ochre on Sunset\'s cream is faint, every tone of Daylight shows', () => {
    expect(keep(withWord('tone:warning'), 'daylight').version.input.run?.warnings).toBeUndefined();
    const run = inlineRun({ theme: 'sunset' });
    const checked = checkStoryboardAnswer(run, withWord('tone:warning'));
    const project = checked.value?.project;
    if (!project) throw new Error('no project');
    const built = { value: { project, sheet: null, answerText: '{}' }, round: 1, answer: '{}' };
    const version = newVersionOf({ run, prompt: { system: 'S', user: 'U', version: 'abc123' }, built, attempts: [{ seconds: 1, answerChars: 1, faults: [] }], provider: 'openai', model: 'gpt-6.2-sol', isAgent: false, costUsd: 0.1, seconds: 3, at: NOW.toISOString() });
    expect(checked.faults.filter((fault) => fault.includes('91%'))).toEqual([]);
    expect(version.input.run?.warnings).toEqual([expect.stringMatching(/in tone:warning show at contrast 2\.\d\d on the stage$/)]);
  });

  it('keeps no warnings when every word shows', () => {
    expect(keep(withWord('tone:light')).version.input.run?.warnings).toBeUndefined();
  });
});
