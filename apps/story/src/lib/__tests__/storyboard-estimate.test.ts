import { describe, expect, it } from 'vitest';
import { aboutSeconds, aboutUsd, estimateAnswerSchema, estimateLines, type ModeEstimate } from '../storyboard-estimate';

const NOTE = 'From measured runs of GPT-6.2 Sol, for 4 segments; prices of GPT-6.2 Sol.';

const estimate = (patch: Partial<ModeEstimate> = {}): ModeEstimate => ({
  mode: 'animated',
  model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
  basis: 'measured',
  costUsd: { one: 0.0414, most: 0.1369 },
  seconds: { one: 29, most: 86 },
  basisNote: NOTE,
  ...patch,
});

describe('aboutSeconds', () => {
  it('rounds to 5 seconds under 90, to minutes from there', () => {
    expect(aboutSeconds(2)).toBe('about 5 s');
    expect(aboutSeconds(29)).toBe('about 30 s');
    expect(aboutSeconds(86)).toBe('about 85 s');
    expect(aboutSeconds(90)).toBe('about 2 min');
    expect(aboutSeconds(150)).toBe('about 3 min');
  });
});

describe('aboutUsd', () => {
  it('says no cost, under a cent, or about the cents', () => {
    expect(aboutUsd(0)).toBe('no cost (local model)');
    expect(aboutUsd(0.004)).toBe('under $0.01');
    expect(aboutUsd(0.0414)).toBe('about $0.04');
  });
});

describe('estimateLines', () => {
  it('gives time and cost, the most, and the note', () => {
    expect(estimateLines(estimate())).toEqual(['about 30 s · about $0.04', 'up to 85 s · $0.14 if the model must answer again', NOTE]);
  });

  it('says the time is not measured for a model without seconds', () => {
    const lines = estimateLines(estimate({ model: { provider: 'anthropic', id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }, seconds: null }));
    expect(lines[0]).toBe('time not measured for Claude Opus 5.5 · about $0.04');
    expect(lines[1]).toBe('up to $0.14 if the model must answer again');
  });

  it('says the cost is not known', () => {
    const lines = estimateLines(estimate({ costUsd: null, seconds: { one: 20, most: 60 } }));
    expect(lines[0]).toBe('about 20 s · cost not known');
    expect(lines[1]).toBe('up to 60 s if the model must answer again');
  });

  it('names a local model as free and gives no second line without seconds', () => {
    const lines = estimateLines(estimate({ model: { provider: 'ollama', id: 'qwen3.5:9b', label: 'Qwen 3.5 9B' }, costUsd: { one: 0, most: 0 }, seconds: null }));
    expect(lines[0]).toBe('time not measured for Qwen 3.5 9B · no cost (local model)');
    expect(lines).toEqual([lines[0], NOTE]);
  });

  it('gives no second line when nothing is known', () => {
    const lines = estimateLines(estimate({ model: { provider: 'google', id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' }, costUsd: null, seconds: null }));
    expect(lines).toEqual(['time not measured for Gemini 2.5 Pro · cost not known', NOTE]);
  });

  it('says not measured yet in one line', () => {
    expect(estimateLines(estimate({ basis: 'not-measured', costUsd: null, seconds: null, basisNote: null }))).toEqual(['Time and cost not measured yet: the first run shows them.']);
  });
});

describe('estimateAnswerSchema', () => {
  it('accepts an answer with a problem only', () => {
    expect(estimateAnswerSchema.safeParse({ problem: 'The storyboard has no words yet.', segments: 0, estimates: null }).success).toBe(true);
  });

  it('refuses an unknown basis', () => {
    const bad = { problem: null, segments: 1, estimates: { 'key-frames': estimate({ basis: 'guess' as never }), animated: estimate() } };
    expect(estimateAnswerSchema.safeParse(bad).success).toBe(false);
  });
});
