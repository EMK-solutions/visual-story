import { describe, expect, it } from 'vitest';
import { parseFlags } from '../../../../scripts/run-http';

/** The flags of the runners that make paid calls (RS P4.fix2). */
describe('parseFlags', () => {
  const read = (...argv: string[]) => parseFlags(argv, ['dry-run'], ['spent', 'host']);

  it('reads switches, values and positional arguments', () => {
    const { values, on, positional } = read('story', '--dry-run', '--spent', '1.9');
    expect([...on]).toEqual(['dry-run']);
    expect([...values]).toEqual([['spent', '1.9']]);
    expect(positional).toEqual(['story']);
  });

  it('refuses an unknown flag and a value joined with "="', () => {
    expect(() => read('--dry-run', '--spend', '1.9')).toThrow('Unknown flag "--spend": the flags are --dry-run, --spent, --host.');
    expect(() => read('--dry-run', '--spent=1.9')).toThrow('Write "--spent 1.9", not "--spent=1.9".');
  });

  it('takes any flag when the names are not given', () => {
    expect(parseFlags(['--other', 'x'], []).values.get('other')).toBe('x');
  });
});
