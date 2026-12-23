import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { composeL0Guide, DEFAULT_GUIDE_SETTINGS, GUIDE_PARTS, loadMixedGuide, readGuideParts, scriptRequest } from '../mixed-guide';
import { PLAIN_LAYOUT_TEXTS } from '../guide-layouts';
import { stageText } from '../guide-theme';

const PARTS_DIR = path.join(__dirname, '..', '..', '..', '..', 'mixed', 'l0', 'parts');

describe('the l0 guide in parts', () => {
  it('has a file for every part it offers', () => {
    const missing = Object.entries(GUIDE_PARTS).flatMap(([slot, names]) => names.filter((name) => !existsSync(path.join(PARTS_DIR, slot, `${name}.md`))).map((name) => `${slot}/${name}`));
    expect(missing).toEqual([]);
  });

  it('fills every slot of the core, and adds the author notes only when given', () => {
    const core = 'A\n\n{{STYLE}}\n\n{{PACE}}\n\nB\n{{COLOURS}}\n\n{{AUTHOR}}## Checks';
    const parts = { style: '## Style\n', pace: '## Pace\n', colours: '- colours\n' };
    expect(composeL0Guide(core, parts)).toBe('A\n\n## Style\n\n## Pace\n\nB\n- colours\n\n## Checks');
    expect(composeL0Guide(core, parts, ' Use our blue. ')).toContain('## From the author\n\nThe author');
    expect(composeL0Guide(core, parts, 'Use our blue.')).toContain('Use our blue.\n\n## Checks');
  });

  it('loads the default guide with no slot left, and another pace when asked', async () => {
    const guide = await loadMixedGuide('l0');
    for (const slot of ['{{STYLE}}', '{{PACE}}', '{{COLOURS}}', '{{AUTHOR}}']) expect(guide).not.toContain(slot);
    expect(guide).toContain('## Pace: calm');
    expect(guide).toContain('## Style: a business presentation');
    const lively = await loadMixedGuide('l0', { ...DEFAULT_GUIDE_SETTINGS, pace: 'lively', author: 'Our logo is never animated.' });
    expect(lively).toContain('## Pace: lively');
    expect(lively).toContain('Our logo is never animated.');
  });
});

describe('composeL0Guide slots', () => {
  const parts = { style: 'S', pace: 'P', colours: 'C' };

  it('fills {{STAGE}} from the parts, or with the legacy sentence when it is left out', () => {
    expect(composeL0Guide('a {{STAGE}} b', { ...parts, stage: 'The stage.' })).toBe('a The stage. b');
    expect(composeL0Guide('a {{STAGE}} b', parts)).toBe(`a ${stageText()} b`);
  });

  it('fills the layout slots from the parts, or with the plain texts when they are left out', () => {
    const slots = '{{FRAME}}|{{CAMERA}}|{{ROOM}}|{{CAMERA_SHAPE}}|{{ICON_SIZE}}|{{LAYOUTS}}';
    const { frame, camera, room, cameraShape, iconSize } = PLAIN_LAYOUT_TEXTS;
    expect(composeL0Guide(slots, parts)).toBe(`${frame}|${camera}|${room}|${cameraShape}|${iconSize}|`);
    expect(composeL0Guide(slots, { ...parts, layout: { frame: 'F', camera: 'C', room: 'R', cameraShape: 'S', iconSize: 'I', layouts: 'L' } })).toBe('F|C|R|S|I|L');
  });

  it('has none of the layout slots in the l0 core', async () => {
    const core = await readFile(path.join(PARTS_DIR, '..', 'core.md'), 'utf8');
    for (const slot of ['FRAME', 'CAMERA', 'ROOM', 'CAMERA_SHAPE', 'ICON_SIZE', 'LAYOUTS']) expect(core).not.toContain(`{{${slot}}}`);
  });

  it('keeps `$` patterns and slot tokens of inserted text verbatim', () => {
    const style = 'Cost $& and $1 and $$ ok';
    expect(composeL0Guide('{{STYLE}}', { ...parts, style })).toBe(style);
    expect(composeL0Guide('{{STYLE}}|{{PACE}}', { ...parts, style: 'keep {{PACE}}' })).toBe('keep {{PACE}}|P');
  });

  it('adds the goal section before the author notes, with only the lines given', () => {
    const text = composeL0Guide('{{AUTHOR}}## Checks', parts, 'Short words.', { audience: 'Board', takeaway: '', purpose: 'A decision' });
    expect(text).toContain('## The goal of this story');
    expect(text).toContain('- Audience: Board\n- What it is for: A decision\n');
    expect(text).not.toContain('takeaway');
    expect(text.indexOf('## The goal of this story')).toBeLessThan(text.indexOf('## From the author'));
    expect(composeL0Guide('{{AUTHOR}}## Checks', parts, undefined, { audience: '', takeaway: ' ', purpose: '' })).toBe('## Checks');
  });

  it('writes the whole goal section word for word, the takeaway before the purpose', () => {
    const goal = { audience: 'Board', purpose: 'A decision', takeaway: 'Payments first' };
    expect(composeL0Guide('{{AUTHOR}}', parts, undefined, goal)).toBe(
      "## The goal of this story\n\nThe author's goal. Every picture serves it: show what this audience needs in order to take this away.\n\n- Audience: Board\n- The one takeaway: Payments first\n- What it is for: A decision\n\n",
    );
  });
});

describe('readGuideParts', () => {
  it('uses the own texts, trimmed, instead of the files', async () => {
    const parts = await readGuideParts({ ...DEFAULT_GUIDE_SETTINGS, styleText: '  My style.  ', paceText: ' My pace. ' });
    expect(parts.style).toBe('My style.');
    expect(parts.pace).toBe('My pace.');
  });

  it('adds the theme to the stage and the colours, and the legacy stage without one', async () => {
    const themed = await readGuideParts({ ...DEFAULT_GUIDE_SETTINGS, theme: 'daylight' });
    expect(themed.stage).toContain('a light stage');
    expect(themed.colours).toContain('Daylight');
    const plain = await readGuideParts(DEFAULT_GUIDE_SETTINGS);
    expect(plain.stage).toBe(stageText());
    expect(plain.colours).not.toContain("author's theme");
  });
});

describe('scriptRequest', () => {
  it('adds the scenes of the author with segment ids', () => {
    const request = scriptRequest(['One.', 'Two.', 'Three.'], undefined, [{ title: 'Start', description: 'A board.', first: 1, last: 2 }, { title: 'End', description: '', first: 3, last: 3 }]);
    expect(request).toContain('1. "Start" speaks segments s1 to s2. A board.');
    expect(request).toContain('2. "End" speaks segment s3.');
    expect(scriptRequest(['One.'])).not.toContain('scenes');
  });

  it('offers figures and no chips in the default guide', async () => {
    const guide = await loadMixedGuide('l0');
    expect(guide).toContain('| Figure |');
    expect(guide).toContain('countFrom');
    expect(guide).not.toMatch(/\bchip/i);
  });

  it('describes the move helpers, templates and the new looks, with what each fixes', async () => {
    const guide = await loadMixedGuide('l0');
    for (const words of ['`slots`', '`stagger`', '"groups"', '| What is fixed |', '"templates"', '"use": "task"', '"labelSide"', '"corners"', '"border"', 'one typeface']) expect(guide).toContain(words);
  });

  it('names the helpers by their v3 names', async () => {
    const guide = await loadMixedGuide('l0');
    for (const words of ['"reveal": {', '"slots": {']) expect(guide).toContain(words);
    for (const words of ['"build": {', '"fill": { "ids"', '### `build`']) expect(guide).not.toContain(words);
  });
});
