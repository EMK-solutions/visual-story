import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HINT_MOVES, assembleKeyFrames, type FreeSegment } from '@visual-flow/story-core';
import { guideVersion } from '../guide';
import { KEY_FRAMES_GUIDE_PATH, KEY_FRAMES_REQUEST_LEAD, keyFramesRequest, loadKeyFramesGuide } from '../key-frames-guide';
import { DEFAULT_GUIDE_SETTINGS } from '../mixed-guide';
import { loadV3Guide, v3ScriptRequest } from '../v3-guide';

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

const guide = () => loadKeyFramesGuide(DEFAULT_GUIDE_SETTINGS);
const lf = (text: string): string => text.replace(/\r\n?/g, '\n');

/** The section of a guide from its `## <title>` line to the next `## ` line outside a fence. */
function section(text: string, title: string): string {
  const lines = lf(text).split('\n');
  const start = lines.findIndex((line) => line.endsWith(`## ${title}`));
  if (start < 0) return '';
  let isInFence = false;
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (line.startsWith('```')) isInFence = !isInFence;
    if (!isInFence && /^(?:\{\{[A-Z_]+\}\})*## /.test(line)) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join('\n');
}

/** The section headings in order, outside fences. */
function headings(text: string): string[] {
  let isInFence = false;
  return lf(text)
    .split('\n')
    .flatMap((line) => {
      if (line.startsWith('```')) isInFence = !isInFence;
      const title = isInFence ? undefined : /^(?:\{\{[A-Z_]+\}\})*## (.+)$/.exec(line)?.[1];
      return title === undefined ? [] : [title];
    });
}

/** The words of the worked example, as its prose gives them. */
const EXAMPLE_SEGMENTS: FreeSegment[] = [
  'Every order starts in our warehouse.',
  'Within an hour, a parcel leaves the shelf.',
  "It travels to the customer's door.",
  'Ninety-eight of a hundred arrive the next day.',
].map((text, index) => ({ id: `s${index + 1}`, text }));

describe('the key-frames guide', () => {
  it('is read from mixed/v3/key-frames.md', () => {
    expect(KEY_FRAMES_GUIDE_PATH.split(path.sep).slice(-3)).toEqual(['mixed', 'v3', 'key-frames.md']);
  });

  it('asks for opacity with a box, and leaves the form of a correction to the request', async () => {
    for (const text of [await guide(), await loadV3Guide(DEFAULT_GUIDE_SETTINGS)]) {
      expect(text).toContain('write `opacity` in every state that has a box');
      expect(text).not.toContain('whole corrected JSON');
    }
  });

  it('starts as a storyboard guide and teaches the hint, its words and their rules', async () => {
    const text = await guide();
    expect(text.startsWith('# Drawing a storyboard')).toBe(true);
    // Template slots (`{{icon}}`) are taught by the shared *Building blocks*; only the guide's own slots must be gone.
    expect(text).not.toMatch(/\{\{[A-Z_]+\}\}/);
    for (const word of HINT_MOVES) expect(text).toContain(`\`${word}\``);
    for (const words of ['"keyVisuals"', '"hint"', '"moves"', '`cut` stands alone', 'one camera word', '`fade` goes only with a camera word']) expect(text).toContain(words);
    for (const words of ['"move": "', '"reveal": "one by one"', '"transitions": [']) expect(text).not.toContain(words);
  });

  it('keeps the shared sections exactly as the v3 guide has them', async () => {
    const [text, v3] = await Promise.all([guide(), loadV3Guide(DEFAULT_GUIDE_SETTINGS)]);
    for (const title of ['Areas', 'What a leaf holds', 'Keep or replace', 'Building blocks']) {
      expect(section(text, title)).not.toBe('');
      expect(section(text, title)).toBe(section(v3, title));
    }
  });

  it('ends with the checks, the author section before them', async () => {
    const text = await guide();
    expect(headings(text).at(-1)).toBe('Checks');
    const withAuthor = await loadKeyFramesGuide({ ...DEFAULT_GUIDE_SETTINGS, author: 'Our logo is never animated.' });
    expect(withAuthor.indexOf('## From the author')).toBeGreaterThan(0);
    expect(withAuthor.indexOf('## From the author')).toBeLessThan(withAuthor.indexOf('## Checks'));
  });

  it('reads the theme, the style and the goal', async () => {
    const text = await loadKeyFramesGuide({ ...DEFAULT_GUIDE_SETTINGS, theme: 'daylight', style: 'data-story', goal: { audience: 'Board', takeaway: 'Payments first', purpose: 'A decision' } });
    expect(text).toContain('a light stage');
    expect(text).toContain('## Style: a data story');
    for (const line of ['Audience: Board', 'The one takeaway: Payments first', 'What it is for: A decision']) expect(text).toContain(line);
  });

  it('carries the Line height section from core.md (TT P2.6)', async () => {
    const text = lf(await guide());
    expect(text).toContain('### Line height');
    expect(text).toContain('| `loose` | 2 × the letter size |');
  });

  it('carries the Labels of copies subsection from core.md once (TT P3.4)', async () => {
    const text = lf(await guide());
    expect(text.split('#### Labels of copies').length - 1).toBe(1);
    expect(text).toContain('"fit": "same"');
  });

  it('gives the same version on every load', async () => {
    expect(guideVersion(await guide())).toBe(guideVersion(await guide()));
  });

  it('has a worked example that assembles without faults, with a hint of two words', async () => {
    const example = section(await guide(), 'A worked example');
    const fence = /```json\n([\s\S]*?)```/.exec(example)?.[1];
    expect(fence).toBeDefined();
    const answer: unknown = JSON.parse(fence ?? '');
    const { project, faults } = assembleKeyFrames(answer, EXAMPLE_SEGMENTS, 'example');
    expect(faults).toEqual([]);
    expect(project).not.toBeNull();
    const snapshots = isRecord(answer) && Array.isArray(answer.snapshots) ? answer.snapshots.filter(isRecord) : [];
    const words = snapshots.map((snapshot) => (isRecord(snapshot.hint) && Array.isArray(snapshot.hint.moves) ? snapshot.hint.moves.length : 0));
    expect(words.some((count) => count >= 2)).toBe(true);
  });
});

describe('keyFramesRequest', () => {
  it('differs from the v3 request by its first line only', () => {
    const [lead, ...rest] = keyFramesRequest(['One.', 'Two.']).split('\n');
    const [, ...v3Rest] = v3ScriptRequest(['One.', 'Two.']).split('\n');
    expect(lead).toBe(KEY_FRAMES_REQUEST_LEAD);
    expect(rest).toEqual(v3Rest);
  });

  it('writes the measured seconds of a segment without "about", and nothing else in another way', () => {
    const leftOut = [{ title: 'Later', after: 1 }];
    const plain = keyFramesRequest(['One.', 'Two.'], undefined, [], leftOut);
    const estimated = plain.split('\n').find((line) => line.startsWith('s1 (about ')) ?? '';
    expect(estimated).not.toBe('');
    expect(keyFramesRequest(['One.', 'Two.'], undefined, [], leftOut, [3.4, null])).toBe(plain.replace(estimated, 's1 (3.4 s) One.'));
  });
});
