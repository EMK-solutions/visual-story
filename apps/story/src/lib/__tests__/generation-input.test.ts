import { describe, expect, it } from 'vitest';
import { authorAdded, generationInputSchema, inputChips, inputDifferences, type GenerationInput } from '../generation-input';

const base: GenerationInput = {
  schema: 1,
  made: 'model',
  format: 'v3',
  script: { segments: ['One.', 'Two.'] },
  guide: {
    core: 'mixed/v3/core.md',
    version: 'aaaa1111',
    params: [
      { name: 'style', preset: 'business' },
      { name: 'pace', preset: 'by-content' },
    ],
    notes: [],
  },
  model: { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
};
const opus: GenerationInput = { ...base, made: 'agent', model: { provider: 'agent', id: 'claude-opus-5-5', label: 'Opus 5.5' } };
const hand: GenerationInput = { schema: 1, made: 'hand', format: 'v3', script: base.script };

describe('generation input', () => {
  it('reads back what it writes, and refuses an unknown scope', () => {
    expect(generationInputSchema.parse(base)).toEqual(base);
    const odd = { ...base, guide: { ...base.guide, notes: [{ scope: 'page', text: 'x' }] } };
    expect(generationInputSchema.safeParse(odd).success).toBe(false);
  });

  it('says who made it, each preset, and what the author added', () => {
    expect(inputChips(base)).toEqual(['GPT-6.2 Sol', 'style: business', 'pace: by-content', 'words only']);
    expect(inputChips(opus)[0]).toBe('Opus 5.5 (agent)');
    expect(inputChips(hand)).toEqual(['by hand']);
    const noted: GenerationInput = {
      ...base,
      guide: {
        ...base.guide!,
        params: [{ name: 'style', preset: 'business', text: 'More diagrams, fewer cards.' }],
        notes: [
          { scope: 'story', text: 'Kanban board' },
          { scope: 'scene', target: 'October', segments: [1], text: 'The board as it was' },
          { scope: 'scene', target: 'November', segments: [2], text: 'The new plan' },
        ],
      },
    };
    expect(authorAdded(noted)).toBe('own style, story note, 2 scene notes');
    expect(inputChips(noted)).toContain('style: own (business)');
  });

  it('names what each variant changes, and nothing for a version alone', () => {
    const lively: GenerationInput = { ...base, guide: { ...base.guide!, params: [{ name: 'style', preset: 'business' }, { name: 'pace', preset: 'lively' }] } };
    const differences = inputDifferences(new Map([['sol', base], ['opus', opus], ['lively', lively]]));
    expect(differences.get('sol')).toEqual(['made by', 'pace']);
    expect(differences.get('opus')).toEqual(['made by', 'pace']);
    expect(differences.get('lively')).toEqual(['made by', 'pace']);
    expect(inputDifferences(new Map([['sol', base], ['lively', lively]])).get('sol')).toEqual(['pace']);
    expect(inputDifferences(new Map([['sol', base]])).get('sol')).toEqual([]);
    const withHand = inputDifferences(new Map([['sol', base], ['hand', hand]]));
    expect(withHand.get('sol')).toEqual([]);
    expect(withHand.has('hand')).toBe(false);
  });
});
