import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { freeSegments } from '@visual-flow/story-core';
import { agentAnswerFiles, agentPrompt, builtRound, draftAnswerName, samePromptMode, sameWords, v3ModelName, v3RunFileName, v3Version, v3Words } from '../v3-run';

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
