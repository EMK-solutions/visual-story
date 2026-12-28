import { FONT_IDS, STAGING_KINDS, THEME_PRESET_IDS } from '@visual-flow/story-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PACE_IDS, STYLE_IDS } from '@/lib/guide-presets';
import { STORY_SHAPES } from '@/lib/story-format';
import { connectMcp, useTempStudio, type McpTestClient } from './mcp-client';

const ANSWER_LIMIT = 8000;

type Choice = Record<string, string>;
type Options = Record<'styles' | 'paces' | 'colours' | 'fonts' | 'shapes' | 'layouts', Choice[]>;

useTempStudio();

describe('list_options', () => {
  let mcp: McpTestClient;
  beforeEach(async () => {
    mcp = await connectMcp();
  });
  afterEach(() => mcp.close());

  it('lists every choice once, with words for it', async () => {
    const answer = await mcp.call('list_options');
    const data = answer.data as unknown as Options;
    const ids = (choices: Choice[]) => choices.map((choice) => choice.id).sort();
    expect(ids(data.styles)).toEqual([...STYLE_IDS].sort());
    expect(ids(data.paces)).toEqual([...PACE_IDS].sort());
    expect(ids(data.colours)).toEqual([...THEME_PRESET_IDS, 'model'].sort());
    expect(ids(data.fonts)).toEqual([...FONT_IDS].sort());
    expect(ids(data.shapes)).toEqual([...STORY_SHAPES].sort());
    expect(data.layouts.map((layout) => layout.kind)).toEqual([...STAGING_KINDS]);
    for (const choice of [...data.styles, ...data.paces, ...data.colours, ...data.shapes]) expect(choice.title, choice.id).toBeTruthy();
    for (const font of data.fonts) expect(font.label, font.id).toBeTruthy();
    for (const layout of data.layouts) expect(layout.meaning, layout.kind).toBeTruthy();
    expect(answer.text.length).toBeLessThan(ANSWER_LIMIT);
    expect(answer.data).toMatchObject({ defaults: { colours: 'midnight', font: 'inter', shape: '16:9' }, limits: { scenes: 40, name: 120 } });
  });

  it('refuses a field it does not have, by name', async () => {
    const answer = await mcp.call('list_options', { colour: 'ocean' });
    expect(answer.isError).toBe(true);
    expect(answer.text).toContain('colour');
  });
});
