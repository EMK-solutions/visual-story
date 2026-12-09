import { describe, expect, it } from 'vitest';
import quarterlyReview from '../fixtures/projects/quarterly-review.script.json';
import { agentScriptJsonSchema, agentScriptSchema, compileScript } from '../verbs/script';
import guide from '../../../../docs/product-modules/story/script-authoring-guide.md?raw';
import explainLayouts from '../../../../apps/story/scripts/explain-layouts.script.json';
import focusChild from '../../../../apps/story/scripts/focus-child.script.json';
import claudeQ4 from '../../../../apps/story/scripts/claude-q4-priorities.script.json';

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

  it('compiles the explain and focus demo scripts in the agent form', () => {
    for (const script of [explainLayouts, focusChild]) {
      expect(agentScriptSchema.safeParse(script).success).toBe(true);
      expect(() => compileScript(script)).not.toThrow();
    }
  });

  it('reads the legacy drill verb as zoom', () => {
    const asZoom = JSON.parse(JSON.stringify(claudeQ4).replace('"verb":"drill"', '"verb":"zoom"')) as unknown;
    expect(JSON.stringify(asZoom)).toContain('"verb":"zoom"');
    expect(compileScript(claudeQ4)).toEqual(compileScript(asZoom));
  });
});
