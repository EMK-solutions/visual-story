import { describe, expect, it } from 'vitest';
import quarterlyReview from '../fixtures/projects/quarterly-review.script.json';
import { agentScriptJsonSchema, agentScriptSchema, compileScript } from '../verbs/script';
import guide from '../../../../docs/product-modules/story/script-authoring-guide.md?raw';

function guideExamples(): unknown[] {
  return [...guide.matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)]
    .map((match) => match[1] ?? '')
    .filter((block) => block.includes('"scenes"'))
    .map((block) => JSON.parse(block) as unknown);
}

function withoutTrace(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value), (key, inner: unknown) => (key === 'why' || key === 'intent' ? undefined : inner));
}

describe('story script authoring', () => {
  it('compiles every example in the authoring guide, in the agent form', () => {
    const examples = guideExamples();
    expect(examples.length).toBeGreaterThanOrEqual(2);
    for (const example of examples) {
      expect(agentScriptSchema.safeParse(example).success).toBe(true);
      expect(() => compileScript(example)).not.toThrow();
    }
  });

  it('ignores the authoring trace when playing', () => {
    expect(JSON.stringify(quarterlyReview)).toContain('"why"');
    expect(compileScript(quarterlyReview)).toEqual(compileScript(withoutTrace(quarterlyReview)));
  });

  it('rejects coordinate-bearing element kinds in the agent form', () => {
    const withPath = {
      ...quarterlyReview,
      elements: [...quarterlyReview.elements, { id: 'route', content: { kind: 'path', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] } }],
    };
    expect(agentScriptSchema.safeParse(withPath).success).toBe(false);
  });

  it('exports a JSON Schema a model API can constrain to', () => {
    const schema = agentScriptJsonSchema();
    expect(schema.type).toBe('object');
    expect(JSON.stringify(schema)).toContain('"cycle"');
  });
});
