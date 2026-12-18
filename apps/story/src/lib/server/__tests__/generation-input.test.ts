import { describe, expect, it } from 'vitest';
import { generationInputSchema } from '@/lib/generation-input';
import { authorNotes, handInput, inputFiles, v3Input } from '../generation-input';

describe('v3Input', () => {
  it('records the script, the guide with its parameters and notes, the model and the run', () => {
    const input = v3Input({
      segments: ['One.', 'Two.', 'Three.'],
      scenes: [{ title: 'October', description: 'The board as it was', first: 1, last: 2 }],
      style: 'A Kanban board',
      guide: { pace: 'by-content' },
      guideVersion: '38c366e2',
      provider: 'openai',
      model: { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
      isAgent: false,
      attempts: 3,
      faults: 0,
      costUsd: 0.45,
      seconds: 381.5,
      at: '2026-12-17T17:44:11.411Z',
      runFile: 'test-runs/v3/x.json',
    });
    expect(generationInputSchema.parse(input)).toEqual(input);
    expect(input.made).toBe('model');
    expect(input.guide?.params).toEqual([
      { name: 'style', preset: 'business' },
      { name: 'pace', preset: 'by-content' },
      { name: 'colours', preset: 'default' },
    ]);
    expect(input.guide?.notes).toEqual([
      { scope: 'story', text: 'A Kanban board' },
      { scope: 'scene', target: 'October', segments: [1, 2], text: 'The board as it was' },
    ]);
  });

  it('keeps notes for every story first, and a hand version has no guide', () => {
    expect(authorNotes({ author: ' Short words. ' })).toEqual([{ scope: 'author', text: 'Short words.' }]);
    expect(handInput('v3', ['One.'], 'By hand.').guide).toBeUndefined();
    expect(inputFiles('v3-sol')).toEqual({ input: 'v3-sol.input.json', prompt: 'v3-sol.prompt.json' });
  });
});
