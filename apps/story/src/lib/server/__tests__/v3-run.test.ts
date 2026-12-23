import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { freeSegments, type Staging } from '@visual-flow/story-core';
import { agentAnswerFiles, agentPrompt, builtRound, draftAnswerName, layoutKey, runLayout, samePromptLayout, samePromptMode, stagingOfWord, sameWords, v3ModelName, v3RunFileName, v3Version, v3Words } from '../v3-run';

const BOARD = path.join('gallery', 'business', 'monthly-planning-board');

describe('v3Words', () => {
  it('reads the words of a story from its gallery pattern', async () => {
    const words = await v3Words('fa-org-chart');
    const dir = path.join('gallery', 'use-cases', 'kl5-04-tree-org-chart');
    const pattern = freeSegments(await readFile(path.join(dir, 'words.narration.md'), 'utf8')).map(({ text }) => text);
    expect(words).toEqual({ segments: pattern, scenes: [], galleryDir: dir });
  });

  it("reads the author's scenes and style beside the words", async () => {
    const words = await v3Words('fa-planning-board');
    const pattern = JSON.parse(await readFile(path.join(BOARD, 'pattern.json'), 'utf8')) as { style: string };
    expect(words.segments).toHaveLength(13);
    expect(words.scenes.map(({ title, first, last }) => [title, first, last])).toEqual([
      ['October: planned against done', 1, 8],
      ['November: the plan', 9, 13],
    ]);
    expect(words.style).toBe(pattern.style);
    expect(words.galleryDir).toBe(BOARD);
  });

  it('reads the words file of a story without a gallery pattern', async () => {
    const words = await v3Words('fa-launch-review');
    expect(words.segments[0]).toBe('Our launch review has three parts: the audience, the message, and the ask.');
    expect(words.galleryDir).toBeUndefined();
    expect(words.scenes).toEqual([]);
  });

  describe('with scenes that say other words', () => {
    let root = '';
    beforeEach(async () => {
      root = await mkdtemp(path.join(os.tmpdir(), 'v3-words-'));
      await mkdir(path.join(root, BOARD), { recursive: true });
      await writeFile(path.join(root, BOARD, 'pattern.json'), '{}');
      await writeFile(path.join(root, BOARD, 'words.narration.md'), 'One.\n\nTwo.\n');
      await writeFile(path.join(root, BOARD, 'words.scenes.md'), '# First\nOne.\n\n# Second\nThree.\n');
    });
    afterEach(() => rm(root, { recursive: true, force: true }));

    it('is an error', async () => {
      await expect(v3Words('fa-planning-board', root)).rejects.toThrow('does not say what the words say');
    });
  });
});

describe('v3ModelName', () => {
  it('names the two models of the round, and any other by its slug', () => {
    expect(v3ModelName('gpt-6.2-sol')).toEqual({ key: 'sol', label: 'GPT-6.2 Sol' });
    expect(v3ModelName('claude-opus-5-5')).toEqual({ key: 'opus', label: 'Opus 5.5' });
    expect(v3ModelName('gpt-x')).toEqual({ key: 'gpt-x', label: 'gpt-x' });
  });
});

describe('v3Version', () => {
  const runFile = path.join('test-runs', 'v3', 'fa-org-chart-by-content-gpt-6.2-sol-t.json');
  const base = { model: 'gpt-6.2-sol', isAgent: false, faults: 0, runFile };

  it('is the first free id of the model', () => {
    expect(v3Version({ ...base, taken: new Set(['v1', 'v3-hand']) })).toEqual({
      id: 'v3-sol',
      label: 'v3, GPT-6.2 Sol',
      style: 'guided',
      file: 'v3-sol-gpt-6.2-sol.project.json',
      source: 'gpt-6.2-sol, /api/v3-agent, test-runs/v3/fa-org-chart-by-content-gpt-6.2-sol-t.json',
    });
    expect(v3Version({ ...base, taken: new Set(['v3-sol']) })?.id).toBe('v3-sol-2');
    expect(v3Version({ ...base, taken: new Set(['v3-sol', ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `v3-sol-${n}`)]) })).toBeNull();
  });

  it('says when an agent wrote it, and how many faults it kept', () => {
    const agent = v3Version({ ...base, model: 'claude-opus-5-5', isAgent: true, taken: new Set() });
    expect(agent?.label).toBe('v3, Opus 5.5 (agent)');
    expect(agent?.source.startsWith('claude-opus-5-5 (agent), ')).toBe(true);
    const faulty = v3Version({ ...base, faults: 3, taken: new Set() });
    expect(faulty?.faults).toBe(3);
    expect(faulty?.label).toBe('v3, GPT-6.2 Sol, 3 faults');
    expect(v3Version({ ...base, faults: 1, taken: new Set() })?.label).toBe('v3, GPT-6.2 Sol, 1 fault');
    expect(v3Version({ ...base, taken: new Set() })).not.toHaveProperty('faults');
  });
});

describe('agentAnswerFiles', () => {
  it('lists the answers in round order, and refuses a gap or a stray name', () => {
    expect(agentAnswerFiles(['answer-2.txt', 'answer-1.txt', 'prompt.json'])).toEqual(['answer-1.txt', 'answer-2.txt']);
    expect(() => agentAnswerFiles(['answer-1.txt', 'answer-3.txt'])).toThrow('answer-2.txt');
    expect(() => agentAnswerFiles(['answer-1.txt', 'answer.txt'])).toThrow('answer.txt');
    expect(agentAnswerFiles([])).toEqual([]);
  });
});

describe('agentPrompt', () => {
  it('is the protocol text, with the system prompt and the user message in their places', () => {
    expect(agentPrompt('S', 'U')).toBe(
      [
        'You answer as a model called through an API, for a test of a writing guide. Do not use any tool: read no file, run no command, search nothing. Everything you need is in this message.',
        '',
        'The text between the lines "=== SYSTEM ===" and "=== USER ===" is your system prompt. The text after "=== USER ===" is the user\'s message. Answer the user\'s message as the system prompt says.',
        '',
        'Your final message is your answer and nothing else.',
        '',
        '=== SYSTEM ===',
        'S',
        '',
        '=== USER ===',
        'U',
      ].join('\n'),
    );
  });
});

describe('draftAnswerName', () => {
  it('names the draft by story and model', () => {
    expect(draftAnswerName('fa-genetics', 'opus')).toBe('fa-genetics.opus.answer.json');
  });
});

describe('builtRound', () => {
  const attempts = [{ faults: ['a', 'b'] }, { faults: ['c'] }, { faults: ['The answer is not valid JSON.'] }];

  it('takes the faults and the answer of round 2 when round 3 built nothing', () => {
    const round = builtRound({ project: { id: 'p' }, projectAttempt: 2, projectAnswer: 'ANSWER-2', attempts });
    expect(round).toEqual({ round: 2, faults: 1, answer: 'ANSWER-2' });
  });

  it('is null when no round built a project', () => {
    expect(builtRound({ project: null, projectAttempt: null, attempts })).toBeNull();
    expect(builtRound({ attempts })).toBeNull();
    expect(builtRound({ project: { id: 'p' }, projectAttempt: 9, projectAnswer: 'x', attempts })).toBeNull();
  });
});

describe('sameWords', () => {
  const current = { segments: ['One.', 'Two.'], scenes: [], style: 'calm' };

  it('is true for the words as stored, with scenes and style optional', () => {
    expect(sameWords({ segments: ['One.', 'Two.'], scenes: [], style: 'calm' }, current)).toBe(true);
    expect(sameWords({ segments: ['One.', 'Two.'], style: 'calm' }, current)).toBe(true);
    expect(sameWords({ segments: ['One.'] }, { segments: ['One.'], scenes: [] })).toBe(true);
  });

  it('is false when a segment, the scenes or the style differ', () => {
    expect(sameWords({ segments: ['One.', 'Three.'], style: 'calm' }, current)).toBe(false);
    expect(sameWords({ segments: ['One.', 'Two.'] }, current)).toBe(false);
    expect(sameWords({ segments: ['One.', 'Two.'], scenes: [{ title: 'A' }], style: 'calm' }, current)).toBe(false);
  });
});

describe('v3RunFileName', () => {
  const run = { id: 'fa-planning-board', pace: 'by-content', model: 'gpt-6.2-sol', isAgent: false, time: '2026-12-19T10-00-00.000Z' };

  it('is the v3 run name without a mode', () => {
    expect(v3RunFileName(run)).toBe('fa-planning-board-by-content-gpt-6.2-sol-2026-12-19T10-00-00.000Z.json');
    expect(v3RunFileName({ ...run, model: 'Claude Opus 5.5', isAgent: true })).toBe('fa-planning-board-by-content-claude-opus-5.5-agent-2026-12-19T10-00-00.000Z.json');
  });

  it('names the key-frames mode before the time, after the agent', () => {
    expect(v3RunFileName({ ...run, mode: 'key-frames' })).toBe('fa-planning-board-by-content-gpt-6.2-sol-key-frames-2026-12-19T10-00-00.000Z.json');
    expect(v3RunFileName({ ...run, isAgent: true, mode: 'key-frames' })).toBe('fa-planning-board-by-content-gpt-6.2-sol-agent-key-frames-2026-12-19T10-00-00.000Z.json');
  });
});

describe('the layouts of a run (RS P4.6)', () => {
  const WORDS: Array<[string, Staging]> = [
    ['content', { kind: 'content' }],
    ['speaker', { kind: 'speaker' }],
    ['beside-left', { kind: 'beside', side: 'left' }],
    ['beside-left-70', { kind: 'beside', side: 'left', share: 70 }],
    ['beside-right', { kind: 'beside', side: 'right' }],
    ['beside-right-70', { kind: 'beside', side: 'right', share: 70 }],
    ['stacked-top', { kind: 'stacked', speaker: 'top' }],
    ['stacked-top-60', { kind: 'stacked', speaker: 'top', share: 60 }],
    ['stacked-bottom', { kind: 'stacked', speaker: 'bottom' }],
    ['stacked-bottom-60', { kind: 'stacked', speaker: 'bottom', share: 60 }],
    ['over-left', { kind: 'over', corner: 'bottom-left' }],
    ['over-right', { kind: 'over', corner: 'bottom-right' }],
  ];
  const scene = (first: number, last: number) => ({ title: `From ${first}`, description: '', first, last });
  const three = { segments: ['1.', '2.', '3.', '4.'], scenes: [scene(1, 1), scene(2, 3), scene(4, 4)] };
  const unscened = { segments: three.segments, scenes: [] };
  const LEFT: Staging = { kind: 'beside', side: 'left' };
  const BELOW: Staging = { kind: 'stacked', speaker: 'bottom' };
  const CONTENT: Staging = { kind: 'content' };

  it.each(WORDS)('reads %s', (word, staging) => {
    expect(stagingOfWord(word)).toEqual(staging);
  });

  it.each(['left', 'beside', 'beside-left-60', 'stacked-top-70', 'over-left-70', 'constructor', ''])('refuses "%s" and lists the words', (word) => {
    expect(() => stagingOfWord(word)).toThrow(`Unknown layout "${word}": ${WORDS.map(([each]) => each).join(', ')}`);
  });

  it('is nothing without flags, and for 16:9 without a speaker', () => {
    expect(runLayout({}, three)).toBeUndefined();
    expect(runLayout({ shape: '16:9', layout: 'content,content,content' }, three)).toBeUndefined();
  });

  it('takes one word for all scenes, or one per scene', () => {
    expect(runLayout({ layout: 'beside-left' }, three)).toEqual({ shape: '16:9', scenes: [{ first: 1, last: 1, staging: LEFT }, { first: 2, last: 3, staging: LEFT }, { first: 4, last: 4, staging: LEFT }] });
    expect(runLayout({ shape: '9:16', layout: 'stacked-bottom, content,stacked-bottom' }, three)).toEqual({ shape: '9:16', scenes: [{ first: 1, last: 1, staging: BELOW }, { first: 2, last: 3, staging: CONTENT }, { first: 4, last: 4, staging: BELOW }] });
  });

  it('is one scene for a story whose author gave none', () => {
    expect(runLayout({ shape: '9:16' }, unscened)).toEqual({ shape: '9:16', scenes: [{ first: 1, last: 4, staging: CONTENT }] });
    expect(() => runLayout({ layout: 'beside-left,content' }, unscened)).toThrow('--layout takes one word, or one per scene: 2 words for 1 scene');
  });

  it('refuses the wrong number of words, an unknown shape and a layout of the other shape', () => {
    expect(() => runLayout({ layout: 'content,beside-left' }, three)).toThrow('--layout takes one word, or one per scene: 2 words for 3 scenes');
    expect(() => runLayout({ shape: '1:1' }, three)).toThrow('Unknown shape "1:1": 16:9, 9:16');
    expect(() => runLayout({ shape: '9:16', layout: 'beside-left' }, three)).toThrow('The layout "beside" does not fit a story in 9:16');
    expect(() => runLayout({ layout: 'stacked-top' }, three)).toThrow('The layout "stacked" does not fit a story in 16:9');
  });

  it('names the shape and each layout once in the name of the run file, before the time', () => {
    const layout = runLayout({ shape: '9:16', layout: 'stacked-bottom,content,stacked-bottom' }, three);
    if (layout === undefined) throw new Error('no layout');
    expect(layoutKey(layout)).toBe('9x16-stacked-bottom+content');
    expect(layoutKey({ shape: '16:9', scenes: [{ first: 1, last: 1, staging: { ...LEFT, share: 70 } }, { first: 2, last: 2, staging: { ...LEFT, share: 60 } }] })).toBe('16x9-beside-left-70+beside-left');
    const run = { id: 'fa-agenda', pace: 'calm', model: 'gpt-6.2-sol', isAgent: false, time: 'T' };
    expect(v3RunFileName({ ...run, mode: 'key-frames', layoutKey: layoutKey(layout) })).toBe('fa-agenda-calm-gpt-6.2-sol-key-frames-9x16-stacked-bottom+content-T.json');
    expect(v3RunFileName({ ...run, layoutKey: layoutKey(layout) })).toBe('fa-agenda-calm-gpt-6.2-sol-9x16-stacked-bottom+content-T.json');
  });

  it('knows a prompt written for the same layout', () => {
    const layout = runLayout({ layout: 'beside-left' }, three);
    expect(samePromptLayout(JSON.parse(JSON.stringify({ layout })) as { layout: unknown }, layout)).toBe(true);
    expect(samePromptLayout({}, undefined)).toBe(true);
    expect(samePromptLayout({}, layout)).toBe(false);
    expect(samePromptLayout({ layout }, undefined)).toBe(false);
    expect(samePromptLayout({ layout }, runLayout({ layout: 'beside-right' }, three))).toBe(false);
  });
});

describe('samePromptMode', () => {
  it('is true for the same mode and for none on both sides', () => {
    expect(samePromptMode({ mode: 'key-frames' }, 'key-frames')).toBe(true);
    expect(samePromptMode({}, undefined)).toBe(true);
  });

  it('is false when one side has a mode the other has not', () => {
    expect(samePromptMode({ mode: 'key-frames' }, undefined)).toBe(false);
    expect(samePromptMode({}, 'key-frames')).toBe(false);
    expect(samePromptMode({ mode: 'animated' }, 'key-frames')).toBe(false);
  });
});
