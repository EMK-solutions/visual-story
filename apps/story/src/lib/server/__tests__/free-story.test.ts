import { freeSegments } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { freeNote, freePrompt, reviseNote } from '../free-story';

const segments = freeSegments('We sold 40 units last year.\nThis year we sold 90.');

describe('freePrompt', () => {
  it('puts the guide, the segments and the note into one message', () => {
    const prompt = freePrompt('THE GUIDE', segments, 'Segments no beat speaks: s2.');
    expect(prompt.indexOf('THE GUIDE')).toBeLessThan(prompt.indexOf('s1: We sold'));
    expect(prompt.indexOf('s2: This year')).toBeLessThan(prompt.indexOf('Segments no beat speaks: s2.'));
    expect(freePrompt('G', segments)).not.toContain('Faults of your last answer');
  });
});

describe('freeNote and reviseNote', () => {
  it('freeNote asks for the whole corrected JSON', () => {
    const note = freeNote('  A fault.  ');
    expect(note.startsWith('## Faults of your last answer')).toBe(true);
    expect(note).toContain('A fault.');
    expect(note.endsWith('nothing else.')).toBe(true);
  });

  it('reviseNote names the designer notes', () => {
    const note = reviseNote('  Too small.  ');
    expect(note.startsWith('## A designer looked at the pictures of your story')).toBe(true);
    expect(note).toContain('\n\nToo small.\n\n');
  });
});
