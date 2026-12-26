import { describe, expect, it } from 'vitest';
import type { SceneNote, Staging } from '@visual-flow/story-core';
import type { StoryLayout, StoryShape } from '@/lib/story-format';
import { drawnScenes, layoutRequest } from '../layout-request';

/** One scene per layout, with these numbers of segments. */
function story(shape: StoryShape, ...scenes: Array<[Staging, number]>): { layout: StoryLayout; notes: SceneNote[] } {
  let last = 0;
  const staged = scenes.map(([staging, count]) => {
    const first = last + 1;
    last += count;
    return { first, last, staging };
  });
  return { layout: { shape, scenes: staged }, notes: staged.map(({ first, last: end }, index) => ({ title: `Scene ${index + 1}`, description: '', first, last: end })) };
}

const CONTENT: Staging = { kind: 'content' };
const SPEAKER: Staging = { kind: 'speaker' };

const TALL = story('9:16', [{ kind: 'stacked', speaker: 'bottom' }, 3], [CONTENT, 1], [{ kind: 'over', corner: 'bottom-right' }, 2], [SPEAKER, 1], [{ kind: 'stacked', speaker: 'top', share: 60 }, 1]);
const WIDE = story('16:9', [{ kind: 'beside', side: 'left' }, 2], [CONTENT, 1], [{ kind: 'over', corner: 'bottom-left' }, 1], [SPEAKER, 2], [{ kind: 'beside', side: 'right', share: 70 }, 1]);

describe('drawnScenes', () => {
  const told = (notes: readonly SceneNote[]): SceneNote[] => notes.map((note) => ({ ...note, description: 'A shelf.' }));

  it('leaves out only the description of a scene that the speaker fills', () => {
    const scenes = told(TALL.notes);
    expect(drawnScenes(scenes, TALL.layout)).toEqual(scenes.map((scene, index) => (index === 3 ? { ...scene, description: '' } : scene)));
  });

  it('is the same list without layouts', () => {
    const scenes = told(TALL.notes);
    expect(drawnScenes(scenes, undefined)).toBe(scenes);
  });
});

describe('layoutRequest', () => {
  it('is the whole section for a 9:16 storyboard with every layout', () => {
    expect(layoutRequest(TALL.layout, TALL.notes, 'key-frames')).toBe(
      [
        '## Layouts',
        '',
        'The output of this story is 9:16, 1080 × 1920.',
        'The author has chosen where a speaker is seen in each scene. Code places the speaker: never draw a speaker, and never write "staging".',
        '- Scene 1, segments 1 to 3: the speaker is below. Your picture is 1080 × 960: coordinates start at 0, 0, and without a camera it shows 0 0 1080 960. A "camera" has the shape 1080:960.',
        '- Scene 2, segment 4: no speaker. Your picture is 1080 × 1920. A "camera" has the shape 1080:1920.',
        '- Scene 3, segments 5 to 6: the speaker stands in the bottom right corner, over your picture. Your picture is 1080 × 1920. A "camera" has the shape 1080:1920. Keep the place from x 546 to 1032 and y 1224 to 1872 of what is seen free of content.',
        '- Scene 4, segment 7: the speaker fills the picture. Write one key frame with only "id", "title" and "hint", and one beat with all the segments: nothing else on it is seen.',
        '- Scene 5, segment 8: the speaker is above. Your picture is 1080 × 1152: coordinates start at 0, 0, and without a camera it shows 0 0 1080 1152. A "camera" has the shape 1080:1152.',
        'A key frame belongs to one scene.',
        'Around a key frame that the speaker fills: the hints into it and out of it use "fade", with "keeps": [], and the key frame after it writes all its areas and contents again.',
      ].join('\n'),
    );
  });

  it('is the whole section for a 16:9 animated draft with every layout', () => {
    expect(layoutRequest(WIDE.layout, WIDE.notes, 'animated')).toBe(
      [
        '## Layouts',
        '',
        'The output of this story is 16:9, 1920 × 1080.',
        'The author has chosen where a speaker is seen in each scene. Code places the speaker: never draw a speaker, and never write "staging".',
        '- Scene 1, segments 1 to 2: the speaker is on the left. Your picture is 1152 × 1080: coordinates start at 0, 0, and without a camera it shows 0 0 1152 1080. A "camera" has the shape 1152:1080.',
        '- Scene 2, segment 3: no speaker. Your picture is 1920 × 1080. A "camera" has the shape 1920:1080.',
        '- Scene 3, segment 4: the speaker stands in the bottom left corner, over your picture. Your picture is 1920 × 1080. A "camera" has the shape 1920:1080. Keep the place from x 48 to 586 and y 494 to 1032 of what is seen free of content.',
        '- Scene 4, segments 5 to 6: the speaker fills the picture. Write one picture with only "id" and "title", and one beat with all the segments: nothing else on it is seen.',
        '- Scene 5, segment 7: the speaker is on the right. Your picture is 1344 × 1080: coordinates start at 0, 0, and without a camera it shows 0 0 1344 1080. A "camera" has the shape 1344:1080.',
        'A picture belongs to one scene.',
        'The picture after one that the speaker fills writes all its areas and contents again.',
      ].join('\n'),
    );
  });

  it('says what stands around a speaker who fills a picture only when one does', () => {
    const { layout, notes } = story('9:16', [CONTENT, 2]);
    for (const mode of ['key-frames', 'animated'] as const) expect(layoutRequest(layout, notes, mode)).not.toMatch(/that the speaker fills/);
  });

  it('names only the segments when the author gave no scenes', () => {
    const lines = layoutRequest(TALL.layout, [], 'key-frames').split('\n').filter((line) => line.startsWith('- '));
    expect(lines.map((line) => line.split(':')[0])).toEqual(['- Segments 1 to 3', '- Segment 4', '- Segments 5 to 6', '- Segment 7', '- Segment 8']);
    expect(lines.map((line) => line.slice(line.indexOf(':')))).toEqual(layoutRequest(TALL.layout, TALL.notes, 'key-frames').split('\n').filter((line) => line.startsWith('- ')).map((line) => line.slice(line.indexOf(':'))));
  });
});
