import { describe, expect, it } from 'vitest';
import { overlayGuide } from '../guide-overlay';

const CORE = ['# Core', '', 'The core preamble.', '', '## One', '', 'First.', '', '## Two', '', 'Second.', '', '{{AUTHOR}}## Checks', '', 'Checked.', ''].join('\n');

describe('overlayGuide', () => {
  it('replaces a section in its place and keeps the others verbatim', () => {
    const result = overlayGuide(CORE, '## Two\n\nSecond, new.\n');
    expect(result).toBe(CORE.replace('Second.', 'Second, new.'));
  });

  it('replaces the preamble when the overlay has one, and keeps the core preamble when it is blank', () => {
    expect(overlayGuide(CORE, '# Overlay\n\nIts own words.\n\n## One\n\nFirst.\n')).toBe(CORE.replace('# Core\n\nThe core preamble.', '# Overlay\n\nIts own words.'));
    expect(overlayGuide(CORE, '\n\n## One\n\nFirst, new.\n')).toBe(CORE.replace('First.', 'First, new.'));
  });

  it('reads `{{AUTHOR}}## Checks` as the section Checks, replaced by an overlay section written so', () => {
    const result = overlayGuide(CORE, '{{AUTHOR}}## Checks\n\nChecked again.\n');
    expect(result).toBe(CORE.replace('Checked.', 'Checked again.'));
    expect(result).toContain('{{AUTHOR}}## Checks');
  });

  it('never reads a line inside a fence as a heading', () => {
    const core = ['## One', '', '```md', '## Not a heading', '```', '', '## Two', '', 'Second.', ''].join('\n');
    expect(overlayGuide(core, '## One\n\nFirst.\n')).toBe(['## One', '', 'First.', '', '## Two', '', 'Second.', ''].join('\n'));
    expect(() => overlayGuide(core, '## Not a heading\n\nx\n')).toThrow('The overlay has a section the core has not: "Not a heading"');
  });

  it('puts the core text of a section where the overlay says KEEP', () => {
    expect(overlayGuide('## One\n\nold $& text\n\n## Two\n\nb\n', '## One\n\nFirst.\n\n{{KEEP}}\n')).toBe('## One\n\nFirst.\n\nold $& text\n\n## Two\n\nb\n');
  });

  it('gives LF line ends for CRLF input', () => {
    const result = overlayGuide(CORE.replace(/\n/g, '\r\n'), '## One\r\n\r\nFirst, new.\r\n');
    expect(result).not.toContain('\r');
    expect(result).toBe(CORE.replace('First.', 'First, new.'));
  });

  it('throws for an overlay section the core has not', () => {
    expect(() => overlayGuide(CORE, '## Three\n\nThird.\n')).toThrow('The overlay has a section the core has not: "Three"');
  });

  it('throws for a heading written twice, in the core or in the overlay', () => {
    expect(() => overlayGuide(`${CORE}## One\n\nAgain.\n`, '')).toThrow('A heading appears twice: "One"');
    expect(() => overlayGuide(CORE, '## One\n\na\n\n## One\n\nb\n')).toThrow('A heading appears twice: "One"');
  });

  it('gives the core with LF line ends for an empty overlay', () => {
    expect(overlayGuide(CORE.replace(/\n/g, '\r\n'), '')).toBe(CORE);
  });
});
