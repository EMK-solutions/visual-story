import { readFileSync } from 'node:fs';
import path from 'node:path';
import { scenePlan, splitSegments } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { SCENE_ID, type StoryboardScene } from '@/lib/storyboard-doc';
import { firstSpokenLine, newSceneId, sceneProblems, sceneStats, scenesFromScript, scenesToScript, storyboardPlan, storyboardTotals } from '@/lib/storyboard-scenes';

const STORY_ROOT = path.resolve(__dirname, '../../..');
/** The plain narrations kept in git (not the files the lab writes beside them). */
const SCRIPT_NARRATIONS = ['script-first-weeks.narration.md', 'script-media-library.narration.md', 'script-quarter-review.narration.md', 'script-warehouse.narration.md'];
const BUSINESS_NARRATIONS = [
  'budget-vs-actual',
  'customer-first-two-weeks',
  'customer-quarterly-review',
  'hiring-steps',
  'incident-handling',
  'marketing-funnel',
  'monthly-planning-board',
  'monthly-support-review',
  'order-to-cash',
  'project-status-erp',
  'purchase-approval',
  'quarterly-sales-review',
  'release-stages',
  'roadmap-update',
  'sprint-review',
  'support-board',
  'training-seats',
  'weekly-warehouse-status',
  'year-in-review',
];
const texts = (spoken: string): string[] => splitSegments(spoken).map(({ text }) => text);
const read = (file: string): string => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const scene = (id: string, title: string, shows: string, speech: string): StoryboardScene => ({ id, title, shows, speech });
const words = (count: number): string => Array.from({ length: count }, () => 'a').join(' ');

describe('scenes and the script text', () => {
  it('round-trips the monthly planning board script', () => {
    const text = read(path.join(STORY_ROOT, 'gallery/business/monthly-planning-board/words.scenes.md'));
    const scenes = scenesFromScript(text);
    expect(scenes.length).toBeGreaterThan(1);
    expect(scenesToScript(scenes)).toBe(text);
    const plan = storyboardPlan(scenes);
    const direct = scenePlan(text, texts);
    expect(plan.segments).toEqual(direct.segments);
    expect(plan.scenes.map(({ first, last }) => [first, last])).toEqual(direct.scenes.map(({ first, last }) => [first, last]));
  });

  it('opens every plain narration as one scene', () => {
    const files = [...SCRIPT_NARRATIONS.map((name) => path.join('scripts', name)), ...BUSINESS_NARRATIONS.map((name) => path.join('gallery/business', name, 'words.narration.md'))].map((file) => path.join(STORY_ROOT, file));
    expect(files.length).toBeGreaterThan(4);
    for (const file of files) {
      const text = read(file).trim();
      const scenes = scenesFromScript(text);
      expect(scenes).toHaveLength(1);
      expect(scenes[0]).toMatchObject({ title: 'Scene 1', shows: '', speech: text });
      expect(scenesToScript(scenes)).toBe(`# Scene 1\n${text}\n`);
      expect(storyboardPlan(scenes).segments).toEqual(texts(text));
    }
  });

  it('round-trips scenes through the text with their ids', () => {
    const scenes = [
      scene('scene-aaaaaaaa', 'First', 'A board.\nIt opens.', 'One line.\n\nA second paragraph.'),
      scene('scene-bbbbbbbb', 'Second', '', 'Words here.'),
      scene('scene-cccccccc', 'Third', 'A chart.', 'Last words.'),
    ];
    const back = scenesFromScript(scenesToScript(scenes), scenes.map((item) => item.id));
    expect(back).toEqual(scenes);
  });

  it('joins words before the first heading to scene 1, or makes a scene of > lines before it', () => {
    const joined = scenesFromScript('Welcome.\n\n# One\n> Shows.\nBody.\n# Two\nMore.');
    expect(joined.map((item) => item.title)).toEqual(['One', 'Two']);
    expect(joined[0]?.speech).toBe('Welcome.\nBody.');
    const lead = scenesFromScript('> Opening picture.\nHello.\n# Next\nBye.');
    expect(lead.map((item) => item.title)).toEqual(['Scene 1', 'Next']);
    expect(lead[0]).toMatchObject({ shows: 'Opening picture.', speech: 'Hello.' });
  });

  it('keeps a heading without words as a scene and names it in the plan', () => {
    const scenes = scenesFromScript('# Empty\n> Nothing said\n# Full\nWords here.');
    expect(scenes.map((item) => item.speech)).toEqual(['', 'Words here.']);
    expect(storyboardPlan(scenes).problems.join(' ')).toContain('"Empty"');
    expect(scenesFromScript('  \n\n')).toEqual([]);
  });

  it('keeps the ids given by position and makes new unique ones for the rest', () => {
    const scenes = scenesFromScript('# A\nOne.\n# B\nTwo.\n# C\nThree.', ['scene-keep0001']);
    expect(scenes[0]?.id).toBe('scene-keep0001');
    expect(new Set(scenes.map((item) => item.id)).size).toBe(3);
    for (const item of scenes) expect(item.id).toMatch(SCENE_ID);
  });

  it('draws a new id again while it is taken', () => {
    const answers = ['aaaaaaaa-1', 'aaaaaaaa-2', 'bbbbbbbb-3'];
    const id = newSceneId(new Set(['scene-aaaaaaaa']), () => answers.shift() ?? 'cccccccc');
    expect(id).toBe('scene-bbbbbbbb');
    expect(id).toMatch(SCENE_ID);
  });

  it('writes blank titles, line breaks in titles and blank show lines in a safe way', () => {
    expect(scenesToScript([scene('scene-1', 'A', '', 'x'), scene('scene-2', '  ', '', 'y')])).toBe('# A\nx\n\n# Scene 2\ny\n');
    expect(scenesToScript([scene('scene-1', 'Two\nlines\r\n here', '\nA\n\n  \nB', 'x')])).toBe('# Two lines here\n> A\n> B\nx\n');
    expect(scenesToScript([])).toBe('');
  });

  it('reports a speech line that would be read as a scene line', () => {
    const plan = storyboardPlan([scene('scene-1', 'T', '', 'Fine.\n# not a heading\n> quoted')]);
    expect(plan.problems.filter((problem) => problem.includes('starts with # or >'))).toHaveLength(2);
  });
});

describe('the problems of one scene', () => {
  it('names a # line and a > line of the speech', () => {
    const problems = sceneProblems(scene('scene-1', 'T', '', 'Fine.\n# not a heading\n> quoted'), 0);
    expect(problems.join(' ')).toContain('"# not a heading"');
    expect(problems.join(' ')).toContain('"> quoted"');
  });

  it('calls a scene without a title by its place', () => {
    expect(sceneProblems(scene('scene-1', ' ', '', 'Fine.\n> quoted'), 2)[0]).toContain('"Scene 3"');
  });

  it('says nothing about a scene without words or without such lines', () => {
    expect(sceneProblems(scene('scene-1', 'T', 'A chart.', ' \n'), 0)).toEqual([]);
    expect(sceneProblems(scene('scene-1', 'T', '', 'Fine.'), 0)).toEqual([]);
  });

  it('gives together what the plan says, also for two scenes with the same title', () => {
    const scenes = [scene('scene-1', 'Same', '', 'One.\n> a'), scene('scene-2', '', '', 'Fine.'), scene('scene-3', 'Same', '', 'Two.\n> b\nMore.\n> c'), scene('scene-4', '', '', 'Three.\n> d')];
    const plan = storyboardPlan(scenes).problems;
    expect(plan).toHaveLength(4);
    expect(scenes.flatMap((item, index) => sceneProblems(item, index))).toEqual(plan);
  });
});

describe('scene statistics', () => {
  it('counts nothing for no speech', () => {
    expect(sceneStats(scene('scene-1', 'T', '', ''))).toEqual({ words: 0, seconds: 0, segments: [] });
  });

  it('has a first spoken line exactly when the scene has segments', () => {
    const first: [string, string][] = [['', ''], [' \n', ''], ['# Risks\n> Two boxes', ''], ['> A van\r\n\r\n It travels. Fast.\nOn.', 'It travels. Fast.'], ['One.\u2028# Two', 'One.']];
    for (const [speech, line] of first) {
      const item = scene('scene-1', 'T', '', speech);
      expect(firstSpokenLine(item)).toBe(line);
      expect(sceneStats(item).segments.length > 0).toBe(line !== '');
    }
  });

  it('gives 60 seconds for 150 words and the engine segments', () => {
    const speech = `${words(150)}. Two sentences.`;
    const stats = sceneStats(scene('scene-1', 'T', '', words(150)));
    expect(stats.words).toBe(150);
    expect(stats.seconds).toBe(60);
    expect(sceneStats(scene('scene-1', 'T', '', speech)).segments).toEqual(texts(speech));
  });

  it('sums the scenes and flags more than 360 words', () => {
    const at360 = [scene('scene-1', 'A', '', words(200)), scene('scene-2', 'B', '', words(160))];
    expect(storyboardTotals(at360)).toMatchObject({ scenes: 2, words: 360, isOverVoiceLimit: false });
    const over = [scene('scene-1', 'A', '', words(200)), scene('scene-2', 'B', '', words(161))];
    expect(storyboardTotals(over)).toMatchObject({ words: 361, isOverVoiceLimit: true });
    expect(storyboardPlan(over).segments).toEqual(over.flatMap((item) => sceneStats(item).segments));
  });
});
