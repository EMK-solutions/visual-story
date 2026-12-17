import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { composeL0Guide, DEFAULT_GUIDE_SETTINGS, GUIDE_PARTS, loadMixedGuide, scriptRequest } from '../mixed-guide';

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
