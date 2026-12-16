import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { composeL0Guide, DEFAULT_GUIDE_SETTINGS, GUIDE_PARTS, loadMixedGuide } from '../mixed-guide';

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
    expect(guide).not.toContain('{{');
    expect(guide).toContain('## Pace: calm');
    expect(guide).toContain('## Style: a business presentation');
    const lively = await loadMixedGuide('l0', { ...DEFAULT_GUIDE_SETTINGS, pace: 'lively', author: 'Our logo is never animated.' });
    expect(lively).toContain('## Pace: lively');
    expect(lively).toContain('Our logo is never animated.');
  });
});
