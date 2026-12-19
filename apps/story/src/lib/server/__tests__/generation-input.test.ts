import { describe, expect, it } from 'vitest';
import { generationInputSchema } from '@/lib/generation-input';
import { KEY_FRAMES_CORE, V3_CORE, authorNotes, handInput, inputFiles, v3Input } from '../generation-input';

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

describe('v3Input with the studio settings', () => {
  const base = {
    segments: ['One.'],
    scenes: [],
    guideVersion: 'abc',
    provider: 'openai',
    model: { id: 'm', label: 'M' },
    isAgent: false,
    attempts: 1,
    faults: 0,
    costUsd: null,
    seconds: 1,
    at: '2026-12-19T10:00:00.000Z',
  };

  it('records an own style text on its parameter', () => {
    const input = v3Input({ ...base, guide: { styleText: 'Our own words.' } });
    expect(input.guide?.params[0]).toEqual({ name: 'style', preset: 'business', text: 'Our own words.' });
    expect(input.guide?.params[1]).toEqual({ name: 'pace', preset: 'calm' });
  });

  it('adds a theme parameter after colours, and only when a theme was given', () => {
    const themed = v3Input({ ...base, guide: { theme: 'ocean' } });
    expect(themed.guide?.params.map((param) => param.name)).toEqual(['style', 'pace', 'colours', 'theme']);
    expect(themed.guide?.params[3]).toEqual({ name: 'theme', preset: 'ocean' });
    expect(v3Input({ ...base, guide: {} }).guide?.params.map((param) => param.name)).toEqual(['style', 'pace', 'colours']);
  });

  it('records a storyboard as the format key-frames with its own core, and a v3 draft as before', () => {
    const storyboard = v3Input({ ...base, guide: {}, format: 'key-frames' });
    expect(storyboard.format).toBe('key-frames');
    expect(storyboard.guide?.core).toBe('mixed/v3/key-frames.md');
    expect(KEY_FRAMES_CORE).toBe('mixed/v3/key-frames.md');
    expect(generationInputSchema.safeParse(storyboard).success).toBe(true);
    const draft = v3Input({ ...base, guide: {} });
    expect(draft.format).toBe('v3');
    expect(draft.guide?.core).toBe(V3_CORE);
    expect(V3_CORE).toBe('mixed/v3/core.md');
  });

  it('records the goal as one story note before the style note, and nothing for a blank goal', () => {
    const notes = authorNotes({ goal: { audience: 'Board', takeaway: '', purpose: 'A decision' }, style: 'Calm.' });
    expect(notes).toEqual([
      { scope: 'story', text: 'Audience: Board\nWhat it is for: A decision' },
      { scope: 'story', text: 'Calm.' },
    ]);
    expect(authorNotes({ goal: { audience: ' ', takeaway: '', purpose: '' } })).toEqual([]);
    expect(generationInputSchema.safeParse(v3Input({ ...base, guide: { theme: 'sunset', goal: { audience: 'A', takeaway: '', purpose: '' } } })).success).toBe(true);
  });

  it('leaves out the notes of scenes that show nothing, and the target of an untitled scene', () => {
    const scenes = [
      { title: 'Order', description: '', first: 1, last: 1 },
      { title: 'Truck', description: '  \n ', first: 2, last: 2 },
      { title: ' ', description: ' A truck on the road ', first: 3, last: 4 },
    ];
    expect(authorNotes({ scenes })).toEqual([{ scope: 'scene', segments: [3, 4], text: 'A truck on the road' }]);
    const input = v3Input({ ...base, segments: ['One.', 'Two.', 'Three.', 'Four.'], scenes, guide: {}, format: 'key-frames' });
    expect(generationInputSchema.safeParse(input).success).toBe(true);
    expect(authorNotes({ scenes: scenes.slice(0, 2) })).toEqual([]);
  });
});
